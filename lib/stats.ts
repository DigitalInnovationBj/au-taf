import { addLocalDays, localDayKey } from './time';
import type { Task } from './types';

export type Period = 7 | 30 | 0;

export type ClientStat = { name: string; done: number; onTime: number };

export type Stats = {
  done: number;
  clean: number;
  rescued: number;
  late: number;
  onTimePct: number;
  completion: { done: number; due: number; pct: number };
  postponed: { count: number; total: number; pct: number };
  critical: { onTime: number; done: number; pct: number };
  streak: number;
  avgAdvanceMs: number | null;
  avgDelayMs: number | null;
  clients: ClientStat[];
};

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

export function computeStats(tasks: Task[], period: Period, now: Date, tz: string): Stats {
  const start = period ? now.getTime() - period * 86_400_000 : -Infinity;
  const t = (s: string | null) => (s ? new Date(s).getTime() : NaN);

  const doneIn = tasks.filter((x) => x.doneAt && t(x.doneAt) >= start);
  let clean = 0;
  let rescued = 0;
  let late = 0;
  const advance: number[] = [];
  const delay: number[] = [];
  for (const x of doneIn) {
    const done = t(x.doneAt);
    if (done <= t(x.firstDeadline)) clean++;
    else if (done <= t(x.deadline)) rescued++;
    else late++;
    if (done <= t(x.deadline)) advance.push(t(x.deadline) - done);
    else delay.push(done - t(x.deadline));
  }

  // Réalisation : parmi les tâches dont la deadline est tombée sur la période.
  const due = tasks.filter((x) => t(x.deadline) <= now.getTime() && t(x.deadline) >= start);
  const dueDone = due.filter((x) => x.doneAt).length;

  const created = tasks.filter((x) => t(x.createdAt) >= start);
  const postponedCount = created.filter((x) => x.postpones > 0).length;

  const crit = doneIn.filter((x) => x.importance === 4);
  const critOnTime = crit.filter((x) => t(x.doneAt) <= t(x.deadline)).length;

  // Série : jours d'affilée (en remontant depuis aujourd'hui) sans aucune tâche en retard.
  let streak = 0;
  if (tasks.length) {
    const firstDay = localDayKey(new Date(Math.min(...tasks.map((x) => t(x.createdAt)))), tz);
    const byDay = new Map<string, Task[]>();
    for (const x of tasks) {
      const k = localDayKey(new Date(x.deadline), tz);
      byDay.set(k, [...(byDay.get(k) ?? []), x]);
    }
    for (let i = 0; i < 730; i++) {
      const day = addLocalDays(now, -i, tz);
      const key = localDayKey(day, tz);
      const bad = (byDay.get(key) ?? []).some((x) => (x.doneAt ? t(x.doneAt) > t(x.deadline) : t(x.deadline) < now.getTime()));
      if (bad) break;
      streak++;
      if (key === firstDay) break;
    }
  }

  const map = new Map<string, ClientStat>();
  for (const x of doneIn) {
    const name = x.clientName ?? 'Moi';
    const c = map.get(name) ?? { name, done: 0, onTime: 0 };
    c.done++;
    if (t(x.doneAt) <= t(x.deadline)) c.onTime++;
    map.set(name, c);
  }

  return {
    done: doneIn.length,
    clean,
    rescued,
    late,
    onTimePct: pct(clean + rescued, doneIn.length),
    completion: { done: dueDone, due: due.length, pct: pct(dueDone, due.length) },
    postponed: { count: postponedCount, total: created.length, pct: pct(postponedCount, created.length) },
    critical: { onTime: critOnTime, done: crit.length, pct: pct(critOnTime, crit.length) },
    streak,
    avgAdvanceMs: avg(advance),
    avgDelayMs: avg(delay),
    clients: [...map.values()].sort((a, b) => b.done - a.done),
  };
}
