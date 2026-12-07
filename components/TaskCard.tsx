import { deadlineChip } from '@/lib/format';
import type { Task } from '@/lib/types';
import { Initials, Ticks } from './ui';
import Icon from './Icon';

const chipStyle = {
  late: { background: 'var(--lime)', color: 'var(--on-lime)' },
  soon: { background: 'var(--accent-bg)', color: 'var(--accent)' },
  later: { background: 'var(--soft)', color: 'var(--muted)' },
};

export default function TaskCard({ task, now, tz, onOpen, onDone }: { task: Task; now: Date; tz: string; onOpen: () => void; onDone: () => void }) {
  const chip = deadlineChip(task, now, tz);
  const late = chip.tone === 'late';
  return (
    <div className={`card${late ? ' late-ring' : ''}`} style={{ padding: '16px 16px 14px', display: 'flex', flexDirection: 'column', gap: 12, position: 'relative' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
        <button onClick={onOpen} style={{ all: 'unset', cursor: 'pointer', fontSize: 16, fontWeight: 600, lineHeight: 1.3, flex: 1 }}>
          {task.title}
          <span style={{ position: 'absolute', inset: 0 }} aria-hidden="true" />
        </button>
        <button aria-label={`Marquer « ${task.title} » terminée`} onClick={onDone} className="done-box" style={{ width: 28, height: 28, flex: 'none', borderRadius: 14, border: '1.5px solid var(--grey)', background: 'transparent', padding: 0, position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'transparent' }}>
          <Icon name="check" size={16} stroke={2.4} />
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
  );
}
