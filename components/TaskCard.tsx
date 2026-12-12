import { useState } from 'react';
import { deadlineChip } from '@/lib/format';
import type { Task } from '@/lib/types';
import { Initials, TaskBadges, Ticks } from './ui';

const chipStyle = {
  late: { background: 'var(--lime)', color: 'var(--on-lime)' },
  soon: { background: 'var(--accent-bg)', color: 'var(--accent)' },
  later: { background: 'var(--soft)', color: 'var(--muted)' },
};

export default function TaskCard({ task, blocker, now, tz, onOpen, onDone }: { task: Task; blocker?: Task; now: Date; tz: string; onOpen: () => void; onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const chip = deadlineChip(task, now, tz);
  const late = chip.tone === 'late';
  const done = () => {
    if (leaving) return;
    setLeaving(true);
    navigator.vibrate?.([20, 30, 40]);
    setTimeout(onDone, 520);
  };
  return (
    <div className={`collapse${leaving ? ' gone' : ''}`}>
    <div className={`card task-card${late ? ' late-ring' : ''}${leaving ? ' leaving' : ''}`} style={{ padding: '16px 16px 14px', display: 'flex', flexDirection: 'column', gap: 12, position: 'relative' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
        <button onClick={onOpen} style={{ all: 'unset', cursor: 'pointer', fontSize: 16, fontWeight: 600, lineHeight: 1.3, flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8, opacity: blocker ? 0.7 : 1 }}>
          {task.title}
          <TaskBadges task={task} blocker={blocker} />
          <span style={{ position: 'absolute', inset: 0 }} aria-hidden="true" />
        </button>
        <button aria-label={`Marquer « ${task.title} » terminée`} onClick={done} className={`done-box${leaving ? ' checked' : ''}`}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5l10 -10" pathLength={1} /></svg>
        </button>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <Initials name={task.clientName ?? 'Moi'} />
          <span style={{ fontSize: 13, color: 'var(--muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{task.clientName ?? 'Sans client'}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 'none' }}>
          <span style={{ display: 'flex', gap: 6 }} title="Importance · priorité">
            <Ticks n={task.importance} />
            <Ticks n={task.priority} color="var(--ink)" />
          </span>
          <span className="num" style={{ height: 26, padding: '0 10px', borderRadius: 13, fontSize: 12, fontWeight: 600, display: 'inline-flex', alignItems: 'center', ...chipStyle[chip.tone] }}>{chip.text}</span>
        </div>
      </div>
    </div>
    </div>
  );
}
