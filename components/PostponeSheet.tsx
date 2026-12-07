import { dayLabel } from '@/lib/format';
import { addLocalDays } from '@/lib/time';
import type { Settings, Task } from '@/lib/types';
import { Sheet, SheetHead } from './ui';

export default function PostponeSheet({ task, settings, now, onClose, onPick }: { task: Task; settings: Settings; now: Date; onClose: () => void; onPick: (d: Date) => void }) {
  const tz = settings.timezone;
  const base = new Date(Math.max(new Date(task.deadline).getTime(), now.getTime()));
  const opts: [string, Date][] = [
    ['+1 heure', new Date(base.getTime() + 3_600_000)],
    ['+3 heures', new Date(base.getTime() + 3 * 3_600_000)],
    ['+1 jour', addLocalDays(base, 1, tz)],
    ['+3 jours', addLocalDays(base, 3, tz)],
  ];
  const left = settings.maxPostpones - task.postpones;
  return (
    <Sheet onClose={onClose} label="Reporter">
      <SheetHead title="Reporter" onClose={onClose} />
      <p style={{ margin: 0, fontSize: 14, color: 'var(--muted)', lineHeight: 1.45 }}>
        Il te reste <strong style={{ color: 'var(--accent)' }}>{left} report{left > 1 ? 's' : ''}</strong> sur {settings.maxPostpones} pour cette tâche. Après, plus de répit.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
        {opts.map(([l, d]) => (
          <button key={l} onClick={() => onPick(d)} style={{ padding: 16, borderRadius: 18, border: '1px solid var(--line)', background: 'var(--soft)', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span className="display" style={{ fontSize: 20 }}>{l}</span>
            <span style={{ fontSize: 12, color: 'var(--muted)' }}>{dayLabel(d, now, tz)}</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}
