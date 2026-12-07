export type ZParts = { y: number; m: number; d: number; h: number; mi: number; wd: number };

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      weekday: 'short',
    });
    fmtCache.set(tz, f);
  }
  return f;
}

const WD: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Date et heure telles qu'affichées dans le fuseau donné. */
export function partsIn(date: Date, tz: string): ZParts {
  const p: Record<string, string> = {};
  for (const x of fmt(tz).formatToParts(date)) p[x.type] = x.value;
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, wd: WD[p.weekday] ?? 0 };
}

/** Construit l'instant correspondant à une date/heure locale dans le fuseau donné. */
export function zoned(y: number, m: number, d: number, h: number, mi: number, tz: string): Date {
  const target = Date.UTC(y, m - 1, d, h, mi);
  let guess = target;
  for (let i = 0; i < 3; i++) {
    const p = partsIn(new Date(guess), tz);
    const shown = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi);
    guess += target - shown;
  }
  return new Date(guess);
}

/** Même heure locale, N jours plus tard (fonctionne aussi pour N négatif). */
export function addLocalDays(date: Date, n: number, tz: string, h?: number, mi?: number): Date {
  const p = partsIn(date, tz);
  const base = new Date(Date.UTC(p.y, p.m - 1, p.d + n));
  return zoned(base.getUTCFullYear(), base.getUTCMonth() + 1, base.getUTCDate(), h ?? p.h, mi ?? p.mi, tz);
}

export function sameLocalDay(a: Date, b: Date, tz: string) {
  const x = partsIn(a, tz);
  const y = partsIn(b, tz);
  return x.y === y.y && x.m === y.m && x.d === y.d;
}

export function localDayKey(date: Date, tz: string) {
  const p = partsIn(date, tz);
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
}

/** Durée lisible : « 2 h 05 », « 45 min », « 3 j ». */
export function humanDuration(ms: number) {
  const min = Math.max(0, Math.round(ms / 60000));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 48) return min % 60 ? `${h} h ${String(min % 60).padStart(2, '0')}` : `${h} h`;
  return `${Math.round(h / 24)} j`;
}

export const hhmm = (p: ZParts) => `${String(p.h).padStart(2, '0')}:${String(p.mi).padStart(2, '0')}`;
