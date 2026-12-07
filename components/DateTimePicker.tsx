'use client';
import { useMemo } from 'react';
import { addLocalDays, partsIn, zoned } from '@/lib/time';
import { Wheel, WHEEL_ROW, type WheelItem } from './Wheel';

const WD = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.'];
const MO = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const WD_LONG = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MO_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const pad = (n: number) => String(n).padStart(2, '0');

const HOURS: WheelItem[] = Array.from({ length: 24 }, (_, h) => ({ value: h, label: pad(h) }));
const MINUTES: WheelItem[] = Array.from({ length: 60 }, (_, m) => ({ value: m, label: pad(m) }));

/** Jour, heure et minute à faire défiler, comme pour régler une alarme. */
export default function DateTimePicker({ value, onChange, now, tz }: { value: Date; onChange: (d: Date) => void; now: Date; tz: string }) {
  const today = partsIn(now, tz);
  const todayKey = Date.UTC(today.y, today.m - 1, today.d);
  const v = partsIn(value, tz);
  const offset = Math.round((Date.UTC(v.y, v.m - 1, v.d) - todayKey) / 86_400_000);
  const start = Math.min(0, offset);

  const days = useMemo<WheelItem[]>(() => {
    const list: WheelItem[] = [];
    for (let i = start; i <= 400; i++) {
      const d = new Date(todayKey + i * 86_400_000);
      const label = i === 0 ? 'Aujourd’hui' : i === 1 ? 'Demain' : i === -1 ? 'Hier' : `${WD[d.getUTCDay()]} ${d.getUTCDate()} ${MO[d.getUTCMonth()]}`;
      list.push({ value: i, label });
    }
    return list;
  }, [start, todayKey]);

  const set = (dayOffset: number, h: number, mi: number) => {
    const d = new Date(todayKey + dayOffset * 86_400_000);
    onChange(zoned(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), h, mi, tz));
  };

  const past = value.getTime() < now.getTime();
  const summary = `${WD_LONG[v.wd]} ${v.d} ${MO_LONG[v.m - 1]}${v.y !== today.y ? ` ${v.y}` : ''} à ${pad(v.h)}:${pad(v.mi)}`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="picker">
        <div className="picker-band" style={{ top: WHEEL_ROW * 2, height: WHEEL_ROW }} aria-hidden="true" />
        <Wheel label="Jour" items={days} value={offset} onChange={(o) => set(o, v.h, v.mi)} width="52%" align="right" />
        <Wheel label="Heure" items={HOURS} value={v.h} onChange={(h) => set(offset, h, v.mi)} width="20%" />
        <span className="display" style={{ fontSize: 22, alignSelf: 'center', color: 'var(--muted)', position: 'relative', zIndex: 1 }}>:</span>
        <Wheel label="Minute" items={MINUTES} value={v.mi} onChange={(mi) => set(offset, v.h, mi)} width="20%" />
      </div>
      <p style={{ margin: 0, textAlign: 'center', fontSize: 14, color: past ? 'var(--accent)' : 'var(--muted)' }} aria-live="polite">
        {past ? 'Cette heure est déjà passée' : summary.charAt(0).toUpperCase() + summary.slice(1)}
      </p>
    </div>
  );
}

export function quickPicks(now: Date, tz: string): [string, Date][] {
  const p = partsIn(now, tz);
  return [
    ['Dans 1 h', new Date(Math.ceil((now.getTime() + 3_600_000) / 300_000) * 300_000)],
    ['Ce soir 18h', zoned(p.y, p.m, p.d, 18, 0, tz)],
    ['Demain 9h', addLocalDays(zoned(p.y, p.m, p.d, 9, 0, tz), 1, tz)],
    ['Vendredi 17h', addLocalDays(zoned(p.y, p.m, p.d, 17, 0, tz), (5 - p.wd + 7) % 7 || 7, tz)],
    ['Lundi 9h', addLocalDays(zoned(p.y, p.m, p.d, 9, 0, tz), (1 - p.wd + 7) % 7 || 7, tz)],
  ].filter(([, d]) => (d as Date).getTime() > now.getTime()) as [string, Date][];
}
