import { countdown, dayLabel, todayEyebrow } from '@/lib/format';
import { localDayKey } from '@/lib/time';
import type { Task } from '@/lib/types';
import { IMPORTANCE } from '@/lib/types';
import Icon from './Icon';
import Logo from './Logo';
import TaskCard from './TaskCard';
import { Ticks } from './ui';

type Props = {
  tasks: Task[];
  now: Date;
  tz: string;
  maxPostpones: number;
  onOpen: (t: Task) => void;
  onDone: (t: Task) => void;
  onPostpone: (t: Task) => void;
  onVoice: () => void;
  onAdd: () => void;
};

export default function Home({ tasks, now, tz, maxPostpones, onOpen, onDone, onPostpone, onVoice, onAdd }: Props) {
  const [first, ...rest] = tasks;
  const late = tasks.filter((t) => new Date(t.deadline) < now).length;
  const today = tasks.filter((t) => localDayKey(new Date(t.deadline), tz) === localDayKey(now, tz)).length;

  return (
    <div className="screen">
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span className="eyebrow">{todayEyebrow(now, tz)}</span>
          <h1 className="display" style={{ fontSize: 40 }}>Au taf.</h1>
        </div>
        <button className="round" onClick={onVoice} aria-label="Dicter une tâche">
          <Icon name="mic" size={20} />
        </button>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
        {[
          [tasks.length, 'à faire', false],
          [late, 'en retard', late > 0],
          [today, "aujourd'hui", false],
        ].map(([n, l, hot]) => (
          <div key={l as string} style={{ padding: '12px 14px', borderRadius: 18, background: 'var(--card)' }}>
            <div className="display num" style={{ fontSize: 26, color: hot ? 'var(--accent)' : undefined }}>{n as number}</div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>{l as string}</div>
          </div>
        ))}
      </div>

      {first ? (
        <Hero task={first} now={now} tz={tz} maxPostpones={maxPostpones} onOpen={() => onOpen(first)} onDone={() => onDone(first)} onPostpone={() => onPostpone(first)} />
      ) : (
        <Empty onAdd={onAdd} onVoice={onVoice} />
      )}

      {rest.length > 0 && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>Ensuite</h2>
            <span style={{ fontSize: 13, color: 'var(--muted)' }}>Importance · priorité</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {rest.map((t) => (
              <TaskCard key={t.id} task={t} now={now} tz={tz} onOpen={() => onOpen(t)} onDone={() => onDone(t)} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Hero({ task, now, tz, maxPostpones, onOpen, onDone, onPostpone }: { task: Task; now: Date; tz: string; maxPostpones: number; onOpen: () => void; onDone: () => void; onPostpone: () => void }) {
  const d = new Date(task.deadline);
  const ms = d.getTime() - now.getTime();
  const late = ms < 0;
  const left = maxPostpones - task.postpones;
  const dim = 'var(--on-lime-soft)';
  return (
    <section className={late ? 'pulse' : undefined} style={{ padding: 20, borderRadius: 28, background: 'var(--lime)', color: 'var(--on-lime)', display: 'flex', flexDirection: 'column', gap: 14, boxShadow: '0 18px 40px rgba(211,255,1,0.12)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="eyebrow hero-eb">
          {late ? 'En retard' : 'Priorité n°1'}
        </span>
        <span style={{ display: 'flex', gap: 6 }} title={IMPORTANCE[task.importance - 1]}>
          <Ticks n={task.importance} color="#111" off="rgba(0,0,0,.18)" />
          <Ticks n={task.priority} color="#111" off="rgba(0,0,0,.18)" />
        </span>
      </div>
      <button onClick={onOpen} style={{ all: 'unset', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 21, fontWeight: 600, lineHeight: 1.25 }}>{task.title}</span>
        <span style={{ fontSize: 13, color: dim }}>{task.clientName ? `Donnée par ${task.clientName}` : 'Pour toi'}</span>
      </button>
      <div>
        <div className="display num" style={{ fontSize: 50 }}>{late ? '+' : ''}{countdown(ms)}</div>
        <div style={{ fontSize: 12, color: dim, marginTop: 6 }}>
          {late ? 'de retard' : 'avant la deadline'} · {dayLabel(d, now, tz).toLowerCase()}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={onDone} style={{ flex: 1, height: 48, borderRadius: 16, border: 0, background: '#111', color: '#d3ff01', fontWeight: 600, fontSize: 15, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <Icon name="check" size={18} stroke={2.2} /> Terminé
        </button>
        <button onClick={onPostpone} disabled={left <= 0} style={{ height: 48, padding: '0 16px', borderRadius: 16, border: '1.5px solid rgba(0,0,0,.2)', background: 'transparent', color: '#111', fontWeight: 600, fontSize: 15, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Icon name="hourglass" size={18} /> {left > 0 ? `Reporter ${task.postpones}/${maxPostpones}` : 'Plus de report'}
        </button>
      </div>
    </section>
  );
}

function Empty({ onAdd, onVoice }: { onAdd: () => void; onVoice: () => void }) {
  return (
    <section className="card" style={{ padding: 24, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, textAlign: 'center' }}>
      <Logo size={64} />
      <h2 className="display" style={{ fontSize: 26 }}>Rien en attente.</h2>
      <p style={{ margin: 0, color: 'var(--muted)', fontSize: 14, lineHeight: 1.45 }}>Profites-en, ou ajoute la prochaine tâche avant de l’oublier.</p>
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="chip" onClick={onAdd}><Icon name="plus" size={16} />Ajouter</button>
        <button className="chip" onClick={onVoice}><Icon name="mic" size={16} />Dicter</button>
      </div>
    </section>
  );
}
