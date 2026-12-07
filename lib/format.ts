import { addLocalDays, hhmm, humanDuration, partsIn, sameLocalDay } from './time';
import type { Task } from './types';

const WD = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.'];
const MO = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const WD_LONG = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

export function dayLabel(date: Date, now: Date, tz: string, withTime = true) {
  const p = partsIn(date, tz);
  const t = withTime ? ` ${hhmm(p)}` : '';
  if (sameLocalDay(date, now, tz)) return `Auj.${t}`;
  if (sameLocalDay(date, addLocalDays(now, 1, tz), tz)) return `Demain${t}`;
  if (sameLocalDay(date, addLocalDays(now, -1, tz), tz)) return `Hier${t}`;
  const diff = (date.getTime() - now.getTime()) / 86_400_000;
  if (diff > 0 && diff < 6) return `${WD[p.wd]}${t}`;
  return `${WD[p.wd]} ${p.d} ${MO[p.m - 1]}${t}`;
}

export function todayEyebrow(now: Date, tz: string) {
  const p = partsIn(now, tz);
  return `${WD_LONG[p.wd]} ${p.d} ${MO[p.m - 1]}`;
}

export type Tone = 'late' | 'soon' | 'later';

export function deadlineChip(task: Task, now: Date, tz: string): { text: string; tone: Tone } {
  const d = new Date(task.deadline);
  const ms = d.getTime() - now.getTime();
  if (ms < 0) return { text: `En retard · ${humanDuration(-ms)}`, tone: 'late' };
  if (ms < 36 * 3_600_000) return { text: ms < 3_600_000 ? `Dans ${humanDuration(ms)}` : dayLabel(d, now, tz), tone: 'soon' };
  return { text: dayLabel(d, now, tz, false), tone: 'later' };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** « 02:14:36 » sous 100 h, sinon « 5 j 04 h ». */
export function countdown(ms: number) {
  const s = Math.floor(Math.abs(ms) / 1000);
  const h = Math.floor(s / 3600);
  if (h >= 100) return `${Math.floor(h / 24)} j ${pad(h % 24)} h`;
  return `${pad(h)}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** Valeurs pour <input type="date"> / <input type="time"> dans le fuseau donné. */
export function toInputs(date: Date, tz: string) {
  const p = partsIn(date, tz);
  return { date: `${p.y}-${pad(p.m)}-${pad(p.d)}`, time: hhmm(p) };
}
