'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { computeStats, type Period } from '@/lib/stats';
import { humanDuration } from '@/lib/time';
import type { Task } from '@/lib/types';
import Icon from './Icon';
import { Initials } from './ui';

type Segment = { value: number; color: string };

/** Anneau en SVG qui se dessine à l'apparition. */
function Ring({ segments, size, stroke, children, label }: { segments: Segment[]; size: number; stroke: number; children?: React.ReactNode; label: string }) {
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const f = requestAnimationFrame(() => requestAnimationFrame(() => setDrawn(true)));
    return () => cancelAnimationFrame(f);
  }, []);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const total = segments.reduce((s, x) => s + x.value, 0);
  const gap = total > 0 && segments.filter((s) => s.value > 0).length > 1 ? Math.min(6, c * 0.012) + stroke * 0.5 : 0;
  let offset = 0;
  return (
    <div style={{ position: 'relative', width: size, height: size, flex: 'none' }} role="img" aria-label={label}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--soft)" strokeWidth={stroke} />
        {total > 0 &&
          segments.map((s, i) => {
            if (!s.value) return null;
            const len = (s.value / total) * c;
            const dash = Math.max(0.001, len - gap);
            const el = (
              <circle
                key={i}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth={stroke}
                strokeLinecap="round"
                strokeDasharray={`${drawn ? dash : 0} ${c}`}
                strokeDashoffset={-offset}
                style={{ transition: `stroke-dasharray 1s cubic-bezier(.2,.8,.2,1) ${0.12 + i * 0.12}s, stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1)` }}
              />
            );
            offset += len;
            return el;
          })}
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>{children}</div>
    </div>
  );
}

/** Nombre qui monte jusqu'à sa valeur. */
function Count({ value, suffix = '' }: { value: number; suffix?: string }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    let f = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / 900);
      const e = 1 - Math.pow(1 - k, 3);
      const v = Math.round(a + (value - a) * e);
      setShown(v);
      if (k < 1) f = requestAnimationFrame(tick);
      else from.current = value;
    };
    f = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(f);
  }, [value]);
  return <span className="num">{shown}{suffix}</span>;
}

const PERIODS: { id: Period; label: string }[] = [
  { id: 7, label: '7 jours' },
  { id: 30, label: '30 jours' },
  { id: 0, label: 'Tout' },
];

export default function Stats({ tasks, now, tz }: { tasks: Task[]; now: Date; tz: string }) {
  const [period, setPeriod] = useState<Period>(7);
  const minute = Math.floor(now.getTime() / 60_000);
  // Recalcul à la minute, pas à chaque seconde.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const s = useMemo(() => computeStats(tasks, period, new Date(minute * 60_000), tz), [tasks, period, minute, tz]);
  const lime = 'var(--lime)';
  const ink = 'var(--ink)';
  const grey = 'var(--grey)';

  const small = (label: string, value: number, sub: string, color: string, i: number, empty: boolean) => (
    <div className="card" style={{ padding: '14px 8px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, ['--i' as string]: i }}>
      <Ring size={78} stroke={8} segments={empty ? [] : [{ value, color }, { value: 100 - value, color: 'transparent' }]} label={`${label} : ${empty ? 'aucune donnée' : `${value} %`}`}>
        <span className="display" style={{ fontSize: 20 }}>{empty ? '—' : <Count value={value} suffix="%" />}</span>
      </Ring>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, textAlign: 'center' }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>{label}</span>
        <span style={{ fontSize: 11, color: 'var(--muted)', lineHeight: 1.3 }}>{sub}</span>
      </div>
    </div>
  );

  const fact = (icon: React.ReactNode, value: React.ReactNode, label: string, i: number, hot = false) => (
    <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10, ['--i' as string]: i }}>
      <span style={{ width: 34, height: 34, borderRadius: 17, background: hot ? 'var(--lime)' : 'var(--soft)', color: hot ? 'var(--on-lime)' : 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{icon}</span>
      <div>
        <div className="display" style={{ fontSize: 26 }}>{value}</div>
        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>{label}</div>
      </div>
    </div>
  );

  const legend = (color: string, label: string, n: number) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <span style={{ width: 10, height: 10, borderRadius: 5, background: color, flex: 'none' }} />
      <span style={{ flex: 1, fontSize: 13, color: 'var(--muted)' }}>{label}</span>
      <span className="num" style={{ fontSize: 14, fontWeight: 600 }}>{n}</span>
    </div>
  );

  return (
    <div className="screen">
      <header style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span className="eyebrow">Performance</span>
        <h1 className="display" style={{ fontSize: 36 }}>Tes stats.</h1>
      </header>

      <div className="seg on-card">
        {PERIODS.map((p) => (
          <button key={p.id} aria-pressed={period === p.id} onClick={() => setPeriod(p.id)} style={{ minHeight: 40, fontSize: 14 }}>{p.label}</button>
        ))}
      </div>

      <section key={period} className="card pop" style={{ padding: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
        <Ring size={210} stroke={18} segments={[{ value: s.clean, color: lime }, { value: s.rescued, color: ink }, { value: s.late, color: grey }]} label={`${s.onTimePct} % des tâches faites à temps`}>
          {s.done ? (
            <>
              <span className="display" style={{ fontSize: 54 }}><Count value={s.onTimePct} suffix="%" /></span>
              <span style={{ fontSize: 13, color: 'var(--muted)', marginTop: 6 }}>faites à temps</span>
            </>
          ) : (
            <span style={{ fontSize: 14, color: 'var(--muted)', maxWidth: 140, lineHeight: 1.4 }}>Aucune tâche terminée sur la période</span>
          )}
        </Ring>
        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {legend(lime, 'À temps, sans report', s.clean)}
          {legend(ink, 'À temps après report', s.rescued)}
          {legend(grey, 'En retard', s.late)}
        </div>
      </section>

      <div key={`s${period}`} className="stagger" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
        {small('Réalisation', s.completion.pct, `${s.completion.done} sur ${s.completion.due} échues`, lime, 0, !s.completion.due)}
        {small('Reportées', s.postponed.pct, `${s.postponed.count} sur ${s.postponed.total} créées`, ink, 1, !s.postponed.total)}
        {small('Critiques', s.critical.pct, `${s.critical.onTime} sur ${s.critical.done} à temps`, lime, 2, !s.critical.done)}
      </div>

      <div key={`f${period}`} className="stagger" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
        {fact(<Icon name="flame" size={18} stroke={2} />, <><Count value={s.streak} /> j</>, 'de série sans retard', 0, s.streak >= 3)}
        {fact(<Icon name="check" size={18} stroke={2.2} />, <Count value={s.done} />, 'tâches faites', 1)}
        {fact(<Icon name="clock" size={18} />, s.avgAdvanceMs !== null ? humanDuration(s.avgAdvanceMs) : '—', 'd’avance en moyenne', 2)}
        {fact(<Icon name="hourglass" size={18} />, s.avgDelayMs !== null ? humanDuration(s.avgDelayMs) : '—', 'de retard moyen', 3)}
      </div>

      {s.clients.length > 0 && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>Par client</h2>
          <div key={`c${period}`} className="card stagger" style={{ padding: '4px 16px' }}>
            {s.clients.map((c, i) => {
              const p = Math.round((c.onTime / c.done) * 100);
              return (
                <div key={c.name} className="row" style={{ ['--i' as string]: i }}>
                  <Initials name={c.name} size={32} />
                  <div className="txt">
                    <span className="t">{c.name}</span>
                    <span className="s">{c.done} faite{c.done > 1 ? 's' : ''} · {c.onTime} à temps</span>
                  </div>
                  <Ring size={44} stroke={5} segments={[{ value: p, color: p >= 80 ? lime : p >= 50 ? ink : grey }, { value: 100 - p, color: 'transparent' }]} label={`${p} % à temps`}>
                    <span className="num" style={{ fontSize: 11, fontWeight: 700 }}>{p}%</span>
                  </Ring>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
