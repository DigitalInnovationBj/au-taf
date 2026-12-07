import { db } from './db';
import { getSettings, listTasks } from './data';
import { pushAll } from './push';
import { GRACE_MS, latestSlot, messageFor } from './reminders';
import { localDayKey, partsIn, zoned } from './time';
import { sortTasks } from './types';

/** Envoie les rappels dus. Idempotent : un même rappel n'est jamais envoyé deux fois. */
export async function runReminders(now = new Date()) {
  const s = await getSettings();
  const sql = await db();
  const tasks = await listTasks({ open: true });
  const sent: string[] = [];

  for (const task of tasks) {
    const slot = latestSlot(task, s, now);
    if (!slot || now.getTime() - slot.at.getTime() > GRACE_MS) continue;
    const ins = (await sql`INSERT INTO sent (task_id, slot) VALUES (${task.id}, ${slot.key})
      ON CONFLICT DO NOTHING RETURNING slot`) as unknown[];
    if (!ins.length) continue;
    const m = messageFor(task, slot, s, now);
    await pushAll({ ...m, tag: `task-${task.id}`, url: `/?tache=${task.id}`, urgent: slot.level === 2 });
    sent.push(`${task.id}:${slot.key}`);
  }

  if (s.recap && tasks.length) {
    const p = partsIn(now, s.timezone);
    const at = zoned(p.y, p.m, p.d, s.recapHour, 0, s.timezone);
    if (now >= at && now.getTime() - at.getTime() <= GRACE_MS * 3) {
      const key = `recap-${localDayKey(now, s.timezone)}`;
      const ins = (await sql`INSERT INTO sent (task_id, slot) VALUES (0, ${key}) ON CONFLICT DO NOTHING RETURNING slot`) as unknown[];
      if (ins.length) {
        const late = tasks.filter((t) => new Date(t.deadline) < now).length;
        const today = tasks.filter((t) => localDayKey(new Date(t.deadline), s.timezone) === localDayKey(now, s.timezone)).length;
        const first = sortTasks(tasks)[0];
        await pushAll({
          title: 'Récap du matin',
          body: `${tasks.length} tâche${tasks.length > 1 ? 's' : ''} ouvertes, ${today} pour aujourd'hui${late ? `, ${late} en retard` : ''}. Commence par : ${first.title}.`,
          tag: 'recap',
          url: '/',
        });
        sent.push(key);
      }
    }
  }

  await sql`DELETE FROM sent WHERE sent_at < now() - interval '30 days'`;
  return sent;
}
