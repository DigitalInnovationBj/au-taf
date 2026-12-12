import { countdown, dayLabel } from '@/lib/format';
import { IMPORTANCE, INTENSITIES, PRIORITY, type Settings, type Task } from '@/lib/types';
import Icon from './Icon';
import { Btn3d, Initials, TaskBadges, Ticks } from './ui';

type Props = {
  task: Task;
  /** Tâche qui doit être finie avant celle-ci (encore ouverte). */
  blocker?: Task;
  /** Tâches qui attendent celle-ci. */
  unlocks: Task[];
  onOpenTask: (t: Task) => void;
  now: Date;
  settings: Settings;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onDone: () => void;
  onReopen: () => void;
  onPostpone: () => void;
};

const RHYTHM = { doux: ['toutes les 2 h', 'toutes les heures'], intensif: ['toutes les heures', 'toutes les 15 min'], 'sans-pitie': ['toutes les 30 min', 'toutes les 10 min'] };

export default function Detail({ task, blocker, unlocks, onOpenTask, now, settings, onBack, onEdit, onDelete, onDone, onReopen, onPostpone }: Props) {
  const tz = settings.timezone;
  const d = new Date(task.deadline);
  const created = new Date(task.createdAt);
  const ms = d.getTime() - now.getTime();
  const late = ms < 0;
  const pct = Math.min(100, Math.max(0, ((now.getTime() - created.getTime()) / Math.max(1, d.getTime() - created.getTime())) * 100));
  const hoursLeft = ms / 3_600_000;
  const phase = task.doneAt ? 'done' : late ? 'late' : hoursLeft < 24 ? 'day' : 'pre';
  const [dayRhythm, lateRhythm] = RHYTHM[task.intensity];
  const left = settings.maxPostpones - task.postpones;

  const info = (label: string, value: string, extra: React.ReactNode) => (
    <div style={{ padding: 14, borderRadius: 18, background: 'var(--card)', display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span style={{ fontSize: 12, color: 'var(--muted)' }}>{label}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>{extra}<span style={{ fontSize: 15, fontWeight: 600 }}>{value}</span></div>
    </div>
  );
  const step = (t: string, s: string, state: 'done' | 'now' | 'next') => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <span style={{ width: 12, height: 12, borderRadius: 6, flex: 'none', ...(state === 'done' ? { background: 'var(--grey)' } : state === 'now' ? { background: 'var(--lime)', boxShadow: '0 0 0 5px rgba(211,255,1,.18)' } : { border: '2px solid var(--grey)' }) }} />
      <span style={{ flex: 1, fontSize: 14, color: state === 'now' ? 'var(--ink)' : 'var(--muted)', fontWeight: state === 'now' ? 600 : 400 }}>{t}</span>
      <span style={{ fontSize: 12, color: state === 'now' ? 'var(--accent)' : 'var(--dim)' }}>{s}</span>
    </div>
  );
  const order = ['pre', 'day', 'late'];
  const st = (p: string) => (phase === 'done' ? 'done' : order.indexOf(p) < order.indexOf(phase) ? 'done' : p === phase ? 'now' : 'next');

  return (
    <div className="screen" style={{ gap: 16, paddingBottom: 'calc(var(--safe-bottom) + 120px)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <button className="round" onClick={onBack} aria-label="Retour"><Icon name="left" size={20} /></button>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="round" onClick={onEdit} aria-label="Modifier"><Icon name="pencil" size={19} /></button>
          <button className="round" onClick={onDelete} aria-label="Supprimer"><Icon name="trash" size={19} /></button>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span className="eyebrow">Tâche · {task.clientName ?? 'Pour toi'}</span>
        <h1 className="display" style={{ fontSize: 28, lineHeight: 1.08 }}>{task.title}</h1>
        {task.source === 'claude' && <TaskBadges task={task} />}
      </div>

      {blocker && !task.doneAt && (
        <button className="card press" onClick={() => onOpenTask(blocker)} style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', width: '100%', borderColor: 'var(--accent-line)' }}>
          <span style={{ width: 40, height: 40, borderRadius: 20, background: 'var(--soft)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><Icon name="lock" size={19} stroke={2} /></span>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1, minWidth: 0 }}>
            <span style={{ fontSize: 12, color: 'var(--muted)' }}>À finir avant</span>
            <span style={{ fontSize: 15, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{blocker.title}</span>
          </span>
          <Icon name="right" size={18} color="var(--muted)" />
        </button>
      )}

      {unlocks.length > 0 && !task.doneAt && (
        <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span style={{ fontSize: 12, color: 'var(--muted)' }}>Débloque ensuite</span>
          {unlocks.map((t) => (
            <button key={t.id} onClick={() => onOpenTask(t)} style={{ all: 'unset', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ width: 8, height: 8, borderRadius: 4, background: 'var(--lime)', flex: 'none' }} />
              <span style={{ flex: 1, fontSize: 14, fontWeight: 500 }}>{t.title}</span>
              <Icon name="right" size={16} color="var(--muted)" />
            </button>
          ))}
        </div>
      )}

      {task.doneAt ? (
        <div className="card" style={{ padding: 18, display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ width: 40, height: 40, borderRadius: 20, background: 'var(--lime)', color: 'var(--on-lime)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={22} stroke={2.4} /></span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontWeight: 600 }}>Terminée</span>
            <span style={{ fontSize: 13, color: 'var(--muted)' }}>{dayLabel(new Date(task.doneAt), now, tz)}</span>
          </div>
        </div>
      ) : (
        <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12, borderColor: 'var(--accent-line)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 13, color: 'var(--muted)' }}>{late ? 'Retard' : 'Temps restant'}</span>
            <span style={{ fontSize: 13, color: 'var(--muted)' }}>{dayLabel(d, now, tz)}</span>
          </div>
          <div className="display num" style={{ fontSize: 56, color: 'var(--accent)' }}>{late ? '+' : ''}{countdown(ms)}</div>
          <div style={{ height: 8, borderRadius: 4, background: 'var(--soft)', overflow: 'hidden' }}>
            <div style={{ width: `${pct}%`, height: 8, borderRadius: 4, background: 'var(--lime)' }} />
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
        {info('Importance', IMPORTANCE[task.importance - 1], <Ticks n={task.importance} />)}
        {info('Priorité', PRIORITY[task.priority - 1], <Ticks n={task.priority} color="var(--ink)" />)}
        {info('Donnée par', task.clientName ?? 'Moi', <Initials name={task.clientName ?? 'Moi'} size={22} />)}
        {info('Reports', `${task.postpones} sur ${settings.maxPostpones}`, (
          <span style={{ display: 'flex', gap: 4 }}>
            {Array.from({ length: Math.max(1, settings.maxPostpones) }).map((_, i) => (
              <span key={i} style={{ width: 10, height: 10, borderRadius: 5, background: i < task.postpones ? 'var(--lime)' : 'var(--grey)' }} />
            ))}
          </span>
        ))}
      </div>

      {task.notes && (
        <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontSize: 15, fontWeight: 600 }}>Note</span>
          <p style={{ margin: 0, fontSize: 14, color: 'var(--muted)', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{task.notes}</p>
        </div>
      )}

      {!task.doneAt && (
        <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 15, fontWeight: 600 }}>Rappels</span>
            <span style={{ fontSize: 12, color: 'var(--muted)' }}>{INTENSITIES.find((i) => i.id === task.intensity)?.label}</span>
          </div>
          {step('J-3 et J-1', settings.prealerts ? '9:00 et la veille 18:00' : 'Désactivés', st('pre'))}
          {step('Jour J', settings.dayof ? dayRhythm : 'Désactivé', st('day'))}
          {step('En retard', settings.late ? lateRhythm : 'Désactivé', st('late'))}
        </div>
      )}

      <div style={{ position: 'fixed', left: '50%', transform: 'translateX(-50%)', width: '100%', maxWidth: 460, bottom: 0, padding: '16px 20px calc(var(--safe-bottom) + 22px)', display: 'flex', gap: 10, background: 'linear-gradient(to bottom, transparent, var(--bg) 35%)', zIndex: 5 }}>
        {task.doneAt ? (
          <Btn3d label="Rouvrir la tâche" icon="rotate" ghost onClick={onReopen} />
        ) : (
          <>
            <Btn3d label={left > 0 ? 'Reporter' : 'Bloqué'} icon="hourglass" ghost onClick={onPostpone} disabled={left <= 0} style={{ width: 140 }} />
            <Btn3d label="Terminée" icon="check" onClick={onDone} style={{ flex: 1 }} />
          </>
        )}
      </div>
    </div>
  );
}
