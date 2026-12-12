'use client';
import { useState } from 'react';
import { countdown, dayLabel, todayEyebrow } from '@/lib/format';
import { localDayKey } from '@/lib/time';
import type { Task } from '@/lib/types';
import { blockerOf, IMPORTANCE } from '@/lib/types';
import Icon from './Icon';
import Logo from './Logo';
import TaskCard from './TaskCard';
import { Initials, Rolling, TaskBadges, Ticks } from './ui';

type Props = {
  tasks: Task[];
  done: Task[];
  now: Date;
  tz: string;
  maxPostpones: number;
  onOpen: (t: Task) => void;
  onDone: (t: Task) => void;
  onPostpone: (t: Task) => void;
  onVoice: () => void;
  onAdd: () => void;
};

export default function Home({ tasks, done, now, tz, maxPostpones, onOpen, onDone, onPostpone, onVoice, onAdd }: Props) {
  const [first, ...rest] = tasks;
  const late = tasks.filter((t) => new Date(t.deadline) < now).length;
  const todayKey = localDayKey(now, tz);
  const today = tasks.filter((t) => localDayKey(new Date(t.deadline), tz) === todayKey).length;
  const doneToday = done.filter((t) => localDayKey(new Date(t.doneAt!), tz) === todayKey).length;

  return (
    <div className="screen">
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span className="eyebrow">{todayEyebrow(now, tz)}</span>
          <h1 className="display" style={{ fontSize: 40 }}>Au taf.</h1>
        </div>
        <button className="round press" onClick={onVoice} aria-label="Dicter une tâche">
          <Icon name="mic" size={20} />
        </button>
      </header>

      <div className="stagger" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
        {([
          [tasks.length, 'à faire', false],
          [late, 'en retard', late > 0],
          [doneToday, 'faites auj.', false],
        ] as const).map(([n, l, hot], i) => (
          <div key={l} style={{ padding: '12px 14px', borderRadius: 18, background: 'var(--card)', ['--i' as string]: i }}>
            <div className="display" style={{ fontSize: 26, color: hot ? 'var(--accent)' : undefined, transition: 'color .3s' }}><Rolling text={String(n)} /></div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>{l}</div>
          </div>
        ))}
      </div>

      {first ? (
        <Hero key={first.id} task={first} now={now} tz={tz} today={today} maxPostpones={maxPostpones} onOpen={() => onOpen(first)} onDone={() => onDone(first)} onPostpone={() => onPostpone(first)} />
      ) : (
        <Empty onAdd={onAdd} onVoice={onVoice} doneToday={doneToday} />
      )}

      {rest.length > 0 && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>Ensuite</h2>
            <span style={{ fontSize: 13, color: 'var(--muted)' }}>Importance · priorité</span>
          </div>
          <div className="stagger list">
            {rest.map((t, i) => (
              <div key={t.id} style={{ ['--i' as string]: Math.min(i, 8) }}>
                <TaskCard task={t} blocker={blockerOf(t, tasks)} now={now} tz={tz} onOpen={() => onOpen(t)} onDone={() => onDone(t)} />
              </div>
            ))}
          </div>
        </section>
      )}

      {done.length > 0 && <DoneList done={done} now={now} tz={tz} onOpen={onOpen} />}
    </div>
  );
}

function Hero({ task, now, tz, maxPostpones, onOpen, onDone, onPostpone }: { task: Task; now: Date; tz: string; today: number; maxPostpones: number; onOpen: () => void; onDone: () => void; onPostpone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const d = new Date(task.deadline);
  const ms = d.getTime() - now.getTime();
  const late = ms < 0;
  const left = maxPostpones - task.postpones;
  const dim = 'var(--on-lime-soft)';
  const finish = () => {
    if (leaving) return;
    setLeaving(true);
    navigator.vibrate?.([20, 30, 60]);
    setTimeout(onDone, 560);
  };
  return (
    <section className={`hero${late ? ' breathe' : ''}${leaving ? ' hero-out' : ''}`}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="eyebrow hero-eb">{late ? 'En retard' : 'Priorité n°1'}</span>
        <span style={{ display: 'flex', gap: 6 }} title={IMPORTANCE[task.importance - 1]}>
          <Ticks n={task.importance} color="#111" off="rgba(0,0,0,.18)" />
          <Ticks n={task.priority} color="#111" off="rgba(0,0,0,.18)" />
        </span>
      </div>
      <button onClick={onOpen} style={{ all: 'unset', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 21, fontWeight: 600, lineHeight: 1.25 }}>{task.title}</span>
        <span style={{ fontSize: 13, color: dim }}>{task.clientName ? `Donnée par ${task.clientName}` : 'Pour toi'}</span>
        {task.source === 'claude' && <span style={{ marginTop: 6 }}><TaskBadges task={task} onHero /></span>}
      </button>
      <div>
        <div className="display" style={{ fontSize: 50, lineHeight: 1 }}><Rolling text={`${late ? '+' : ''}${countdown(ms)}`} /></div>
        <div style={{ fontSize: 12, color: dim, marginTop: 6 }}>
          {late ? 'de retard' : 'avant la deadline'} · {dayLabel(d, now, tz).toLowerCase()}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="press" onClick={finish} style={{ flex: 1, height: 48, borderRadius: 16, border: 0, background: '#111', color: '#d3ff01', fontWeight: 600, fontSize: 15, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <svg className={leaving ? 'draw' : undefined} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5l10 -10" pathLength={1} /></svg>
          {leaving ? 'Bien joué' : 'Terminé'}
        </button>
        <button className="press" onClick={onPostpone} disabled={left <= 0} style={{ height: 48, padding: '0 16px', borderRadius: 16, border: '1.5px solid rgba(0,0,0,.2)', background: 'transparent', color: '#111', fontWeight: 600, fontSize: 15, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Icon name="hourglass" size={18} /> {left > 0 ? `Reporter ${task.postpones}/${maxPostpones}` : 'Plus de report'}
        </button>
      </div>
    </section>
  );
}

function DoneList({ done, now, tz, onOpen }: { done: Task[]; now: Date; tz: string; onOpen: (t: Task) => void }) {
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const shown = all ? done : done.slice(0, 6);
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} style={{ all: 'unset', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
          Terminées
          <span className="num" style={{ fontSize: 12, fontWeight: 600, padding: '2px 8px', borderRadius: 10, background: 'var(--soft)', color: 'var(--muted)' }}>{done.length}</span>
        </h2>
        <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, color: 'var(--muted)' }}>
          {open ? 'Masquer' : 'Afficher'}
          <span style={{ display: 'flex', transform: `rotate(${open ? 90 : 0}deg)`, transition: 'transform .3s cubic-bezier(.2,.8,.2,1)' }}><Icon name="right" size={16} /></span>
        </span>
      </button>
      <div className={`expand${open ? ' open' : ''}`}>
        <div>
          <div className="card" style={{ padding: '2px 16px' }}>
            {shown.map((t) => (
              <button key={t.id} className="done-row press" onClick={() => onOpen(t)}>
                <span className="done-tick"><Icon name="check" size={13} stroke={2.6} /></span>
                <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2, textAlign: 'left' }}>
                  <span style={{ fontSize: 15, textDecoration: 'line-through', textDecorationColor: 'var(--grey)', color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</span>
                  <span style={{ fontSize: 12, color: 'var(--dim)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Initials name={t.clientName ?? 'Moi'} size={16} />
                    {t.clientName ?? 'Moi'} · faite {dayLabel(new Date(t.doneAt!), now, tz).toLowerCase()}
                  </span>
                </span>
              </button>
            ))}
            {done.length > shown.length && (
              <button className="done-row" onClick={() => setAll(true)} style={{ justifyContent: 'center', color: 'var(--accent)', fontWeight: 600, fontSize: 14 }}>
                Voir les {done.length - shown.length} autres
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function Empty({ onAdd, onVoice, doneToday }: { onAdd: () => void; onVoice: () => void; doneToday: number }) {
  return (
    <section className="card pop" style={{ padding: 24, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, textAlign: 'center' }}>
      <div className="float"><Logo size={64} /></div>
      <h2 className="display" style={{ fontSize: 26 }}>{doneToday ? 'Tout est fait.' : 'Rien en attente.'}</h2>
      <p style={{ margin: 0, color: 'var(--muted)', fontSize: 14, lineHeight: 1.45 }}>
        {doneToday ? `${doneToday} tâche${doneToday > 1 ? 's' : ''} bouclée${doneToday > 1 ? 's' : ''} aujourd’hui. Ajoute la suivante avant de l’oublier.` : 'Profites-en, ou ajoute la prochaine tâche avant de l’oublier.'}
      </p>
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="chip press" onClick={onAdd}><Icon name="plus" size={16} />Ajouter</button>
        <button className="chip press" onClick={onVoice}><Icon name="mic" size={16} />Dicter</button>
      </div>
    </section>
  );
}
