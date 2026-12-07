import { NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { db } from '@/lib/db';
import { clampLevel, getSettings, listTasks } from '@/lib/data';
import type { Intensity } from '@/lib/types';

export const dynamic = 'force-dynamic';

const INTENSITIES: Intensity[] = ['doux', 'intensif', 'sans-pitie'];

export async function GET(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const all = new URL(req.url).searchParams.get('all') === '1';
  return NextResponse.json({ tasks: await listTasks({ open: !all }) });
}

export async function POST(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const b = await req.json().catch(() => ({}));
  const title = String(b.title ?? '').trim().slice(0, 200);
  const deadline = new Date(b.deadline);
  if (!title) return NextResponse.json({ error: 'Il manque la tâche' }, { status: 400 });
  if (Number.isNaN(deadline.getTime())) return NextResponse.json({ error: 'Deadline invalide' }, { status: 400 });
  const s = await getSettings();
  const intensity: Intensity = INTENSITIES.includes(b.intensity) ? b.intensity : s.intensity;
  const sql = await db();
  const rows = (await sql`INSERT INTO tasks (title, client_id, importance, priority, deadline, first_deadline, intensity, notes)
    VALUES (${title}, ${b.clientId ?? null}, ${clampLevel(b.importance)}, ${clampLevel(b.priority)},
      ${deadline.toISOString()}, ${deadline.toISOString()}, ${intensity}, ${String(b.notes ?? '').slice(0, 2000)})
    RETURNING id`) as { id: number }[];
  const [task] = await listTasks({ id: rows[0].id });
  return NextResponse.json({ task });
}
