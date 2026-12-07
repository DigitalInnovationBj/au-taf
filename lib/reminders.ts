import type { Intensity, Settings, Task } from './types';
import { addLocalDays, humanDuration, partsIn, hhmm, zoned } from './time';

export type Slot = { key: string; at: Date; level: 0 | 1 | 2 };
export type Message = { title: string; body: string };

const MIN = 60_000;
/** Intervalle des rappels le jour J, puis en retard (minutes). */
const RHYTHM: Record<Intensity, { dayof: number; late: number }> = {
  doux: { dayof: 120, late: 60 },
  intensif: { dayof: 60, late: 15 },
  'sans-pitie': { dayof: 30, late: 10 },
};

/** Au-delà de cette fenêtre, un rappel manqué n'est plus envoyé (évite les rafales). */
export const GRACE_MS = 20 * MIN;

function inSilence(at: Date, s: Settings) {
  if (!s.silence) return false;
  const h = partsIn(at, s.timezone).h;
  return s.silenceFrom > s.silenceTo ? h >= s.silenceFrom || h < s.silenceTo : h >= s.silenceFrom && h < s.silenceTo;
}

/** Le dernier rappel prévu à l'instant `now` pour cette tâche, ou null. */
export function latestSlot(task: Task, s: Settings, now: Date): Slot | null {
  if (task.doneAt) return null;
  const tz = s.timezone;
  const deadline = new Date(task.deadline);
  const created = new Date(task.createdAt);
  const r = RHYTHM[task.intensity] ?? RHYTHM.intensif;
  const candidates: Slot[] = [];

  if (s.late && now >= deadline) {
    const k = Math.floor((now.getTime() - deadline.getTime()) / (r.late * MIN));
    for (let i = k; i >= Math.max(0, k - 200); i--) {
      const at = new Date(deadline.getTime() + i * r.late * MIN);
      if (!inSilence(at, s)) {
        candidates.push({ key: `late-${at.toISOString()}`, at, level: 2 });
        break;
      }
    }
  }

  if (s.dayof) {
    const p = partsIn(deadline, tz);
    const dayStart = zoned(p.y, p.m, p.d, 8, 0, tz);
    const from = Math.max(dayStart.getTime(), created.getTime());
    const upto = Math.min(now.getTime(), deadline.getTime() - 1);
    if (upto >= from) {
      // Aligné sur la deadline : « plus que 3 h », « plus que 2 h »…
      const k = Math.ceil((deadline.getTime() - upto) / (r.dayof * MIN));
      for (let i = k; i < k + 48; i++) {
        const at = new Date(deadline.getTime() - i * r.dayof * MIN);
        if (at.getTime() < from) break;
        if (!inSilence(at, s)) {
          candidates.push({ key: `day-${at.toISOString()}`, at, level: 1 });
          break;
        }
      }
    }
  }

  if (s.prealerts) {
    const pre = [
      addLocalDays(deadline, -3, tz, 9, 0),
      addLocalDays(deadline, -1, tz, 9, 0),
      addLocalDays(deadline, -1, tz, 18, 0),
    ];
    for (const at of pre) {
      if (at <= now && at > created && at < deadline && !inSilence(at, s)) {
        candidates.push({ key: `pre-${at.toISOString()}`, at, level: 0 });
      }
    }
  }

  if (!candidates.length) return null;
  return candidates.reduce((a, b) => (b.at > a.at ? b : a));
}

function pick<T>(list: T[], seed: number) {
  return list[Math.abs(seed) % list.length];
}

export function messageFor(task: Task, slot: Slot, s: Settings, now: Date): Message {
  const who = task.clientName ? ` (${task.clientName})` : '';
  const t = `${task.title}${who}`;
  const deadline = new Date(task.deadline);
  const seed = Math.floor(slot.at.getTime() / MIN) + task.id;
  const left = humanDuration(deadline.getTime() - (slot.level === 1 ? slot.at.getTime() : now.getTime()));
  const late = humanDuration(now.getTime() - deadline.getTime());
  const dl = partsIn(deadline, s.timezone);

  if (slot.level === 0) {
    const tomorrow = addLocalDays(now, 1, s.timezone);
    const tp = partsIn(tomorrow, s.timezone);
    const when = tp.d === dl.d && tp.m === dl.m ? `Demain ${hhmm(dl)}` : `Dans ${left}`;
    return {
      title: when,
      body: pick(
        [`${t}. Tu t'y mets quand ?`, `${t} arrive. Prends de l'avance, pour une fois.`, `On en parle maintenant : ${t}.`],
        seed,
      ),
    };
  }
  if (slot.level === 1) {
    return {
      title: `Plus que ${left}`,
      body: pick(
        [
          `${t} ne va pas se faire toute seule.`,
          `${t} : toujours pas cochée. Ferme le reste.`,
          `Deadline à ${hhmm(dl)}. ${t}. Au taf.`,
          `${t}. Le chrono tourne, toi pas encore.`,
        ],
        seed,
      ),
    };
  }
  const left2 = Math.max(0, s.maxPostpones - task.postpones);
  return {
    title: `${late} de retard`,
    body: pick(
      [
        `${t}. Ouvre l'app. Maintenant.`,
        `${task.clientName ?? 'On'} attend. ${task.title}, tout de suite.`,
        `Encore là ? ${t} est en retard.`,
        left2 > 0 ? `${t}. Il te reste ${left2} report${left2 > 1 ? 's' : ''}, après c'est fini.` : `${t}. Plus aucun report possible.`,
      ],
      seed,
    ),
  };
}
