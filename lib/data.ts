import { db, getSetting } from './db';
import { DEFAULT_SETTINGS, type Settings, type Task } from './types';

type Row = {
  id: number;
  title: string;
  client_id: number | null;
  client_name: string | null;
  importance: number;
  priority: number;
  deadline: string | Date;
  first_deadline: string | Date | null;
  intensity: Task['intensity'];
  notes: string;
  postpones: number;
  done_at: string | Date | null;
  created_at: string | Date;
  source: string | null;
  blocked_by: number | null;
};

const iso = (v: string | Date) => new Date(v).toISOString();

export function toTask(r: Row): Task {
  return {
    id: r.id,
    title: r.title,
    clientId: r.client_id,
    clientName: r.client_name,
    importance: r.importance,
    priority: r.priority,
    deadline: iso(r.deadline),
    firstDeadline: iso(r.first_deadline ?? r.deadline),
    intensity: r.intensity,
    notes: r.notes,
    postpones: r.postpones,
    doneAt: r.done_at ? iso(r.done_at) : null,
    createdAt: iso(r.created_at),
    source: r.source === 'claude' ? 'claude' : 'app',
    blockedBy: r.blocked_by ?? null,
  };
}

export async function listTasks(opts: { open?: boolean; id?: number } = {}) {
  const sql = await db();
  const rows = (await sql`
    SELECT t.*, c.name AS client_name FROM tasks t
    LEFT JOIN clients c ON c.id = t.client_id
    WHERE (${opts.id ?? null}::int IS NULL OR t.id = ${opts.id ?? null}::int)
      AND (${opts.open ?? false}::boolean = false OR t.done_at IS NULL)
    ORDER BY t.done_at DESC NULLS FIRST, t.deadline ASC
    LIMIT 500`) as Row[];
  return rows.map(toTask);
}

export async function getSettings(): Promise<Settings> {
  const stored = await getSetting<Partial<Settings>>('prefs', {});
  return { ...DEFAULT_SETTINGS, ...stored };
}

export const clampLevel = (n: unknown, fallback = 2) => {
  const v = Math.round(Number(n));
  return v >= 1 && v <= 4 ? v : fallback;
};
