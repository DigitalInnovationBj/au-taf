'use client';
import { useState } from 'react';
import { toInputs } from '@/lib/format';
import { addLocalDays, partsIn, zoned } from '@/lib/time';
import { IMPORTANCE, INTENSITIES, PRIORITY, type Client, type Intensity, type Settings, type Task } from '@/lib/types';
import Icon from './Icon';
import { Btn3d, Sheet, SheetHead } from './ui';

export type Draft = {
  title: string;
  clientId: number | null;
  importance: number;
  priority: number;
  deadline: Date;
  intensity: Intensity;
  notes: string;
};

type Props = {
  task?: Task;
  initial?: Partial<Draft>;
  transcript?: string;
  clients: Client[];
  settings: Settings;
  now: Date;
  onClose: () => void;
  onSave: (d: Draft) => Promise<void>;
  onCreateClient: (name: string) => Promise<Client | null>;
  onVoice: () => void;
};

export default function AddSheet({ task, initial, transcript, clients, settings, now, onClose, onSave, onCreateClient, onVoice }: Props) {
  const tz = settings.timezone;
  const defaultDeadline = () => {
    const p = partsIn(now, tz);
    const tonight = zoned(p.y, p.m, p.d, 18, 0, tz);
    return tonight.getTime() - now.getTime() > 2 * 3_600_000 ? tonight : addLocalDays(tonight, 1, tz);
  };
  const start = task
    ? { title: task.title, clientId: task.clientId, importance: task.importance, priority: task.priority, deadline: new Date(task.deadline), intensity: task.intensity, notes: task.notes }
    : { title: '', clientId: null, importance: 2, priority: 2, deadline: defaultDeadline(), intensity: settings.intensity, notes: '', ...initial };
  const [d, setD] = useState<Draft>(start as Draft);
  const [showNotes, setShowNotes] = useState(Boolean(start.notes));
  const [newClient, setNewClient] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));
  const inputs = toInputs(d.deadline, tz);

  const setDate = (date: string, time: string) => {
    const [y, m, dd] = date.split('-').map(Number);
    const [h, mi] = time.split(':').map(Number);
    if ([y, m, dd, h, mi].some((n) => Number.isNaN(n))) return;
    set({ deadline: zoned(y, m, dd, h, mi, tz) });
  };

  const p = partsIn(now, tz);
  const quick: [string, Date][] = [
    ['Dans 1 h', new Date(Math.ceil((now.getTime() + 3_600_000) / 900_000) * 900_000)],
    ['Ce soir', zoned(p.y, p.m, p.d, 18, 0, tz)],
    ['Demain matin', addLocalDays(zoned(p.y, p.m, p.d, 10, 0, tz), 1, tz)],
    ['Vendredi', addLocalDays(zoned(p.y, p.m, p.d, 17, 0, tz), (5 - p.wd + 7) % 7 || 7, tz)],
  ];

  const addClient = async () => {
    if (!newClient?.trim()) return setNewClient(null);
    const c = await onCreateClient(newClient.trim());
    if (c) set({ clientId: c.id });
    setNewClient(null);
  };

  const submit = async () => {
    if (!d.title.trim()) return setError('Écris (ou dicte) la tâche.');
    setBusy(true);
    setError('');
    try {
      await onSave({ ...d, title: d.title.trim() });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const seg = (label: string, hint: string, value: number, labels: string[], key: 'importance' | 'priority') => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span className="label">{label}</span>
        <span style={{ fontSize: 12, color: 'var(--dim)' }}>{hint}</span>
      </div>
      <div className="seg">
        {labels.map((l, i) => (
          <button key={l} aria-pressed={value === i + 1} onClick={() => set({ [key]: i + 1 })}>
            <span className="display" style={{ fontSize: 16 }}>{i + 1}</span>
            <span style={{ fontSize: 10 }}>{l}</span>
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <Sheet onClose={onClose} label={task ? 'Modifier la tâche' : 'Nouvelle tâche'}>
      <SheetHead title={task ? 'Modifier' : 'Nouvelle tâche'} onClose={onClose} />

      {transcript && (
        <div style={{ padding: '12px 14px', borderRadius: 16, background: 'var(--accent-bg)', border: '1px solid var(--accent-line)', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <Icon name="mic" size={18} color="var(--accent)" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent)' }}>Compris depuis ta dictée, vérifie et ajoute</span>
            <span style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.4 }}>« {transcript} »</span>
          </div>
        </div>
      )}

      <label style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="label">La tâche</span>
        <div style={{ position: 'relative' }}>
          <input className="field" value={d.title} onChange={(e) => set({ title: e.target.value })} placeholder="Ex. Livrer la maquette" autoFocus={!task && !transcript} style={{ paddingRight: 56 }} enterKeyHint="done" />
          {!task && (
            <button type="button" onClick={onVoice} aria-label="Dicter" style={{ position: 'absolute', right: 6, top: 6, width: 40, height: 40, borderRadius: 12, border: 0, background: 'var(--card)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="mic" size={18} color="var(--accent)" />
            </button>
          )}
        </div>
      </label>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="label">Donnée par</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button className="chip" aria-pressed={d.clientId === null} onClick={() => set({ clientId: null })}>Moi</button>
          {clients.map((c) => (
            <button key={c.id} className="chip" aria-pressed={d.clientId === c.id} onClick={() => set({ clientId: c.id })}>{c.name}</button>
          ))}
          {newClient === null ? (
            <button className="chip" onClick={() => setNewClient('')} style={{ borderStyle: 'dashed', borderColor: 'var(--grey)', background: 'transparent', color: 'var(--muted)' }}>
              <Icon name="plus" size={14} stroke={2} />Nouveau
            </button>
          ) : (
            <span style={{ display: 'flex', gap: 6, width: '100%' }}>
              <input className="field" style={{ height: 40, fontSize: 15 }} autoFocus value={newClient} placeholder="Nom du client" onChange={(e) => setNewClient(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addClient()} />
              <button className="chip" style={{ height: 40, background: 'var(--lime)', color: 'var(--on-lime)', border: 0 }} onClick={addClient}>OK</button>
            </span>
          )}
        </div>
      </div>

      {seg('Importance', 'Ce que ça pèse', d.importance, IMPORTANCE, 'importance')}
      {seg('Priorité', 'Quand ça presse', d.priority, PRIORITY, 'priority')}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="label">Deadline</span>
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', margin: '0 -20px', padding: '0 20px', scrollbarWidth: 'none' }}>
          {quick.map(([l, at]) => (
            <button key={l} className="chip" style={{ height: 32, fontSize: 13, flex: 'none' }} aria-pressed={Math.abs(at.getTime() - d.deadline.getTime()) < 60_000} onClick={() => set({ deadline: at })}>{l}</button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <label className="field" style={{ display: 'flex', alignItems: 'center', gap: 10, height: 50, flex: 1, position: 'relative' }}>
            <Icon name="calendar" size={18} color="var(--accent)" />
            <input type="date" aria-label="Date" value={inputs.date} onChange={(e) => setDate(e.target.value, inputs.time)} style={{ border: 0, background: 'transparent', outline: 'none', flex: 1, minWidth: 0, fontSize: 15 }} />
          </label>
          <label className="field" style={{ display: 'flex', alignItems: 'center', gap: 10, height: 50, width: 124 }}>
            <Icon name="clock" size={18} color="var(--accent)" />
            <input type="time" aria-label="Heure" value={inputs.time} onChange={(e) => setDate(inputs.date, e.target.value)} className="num" style={{ border: 0, background: 'transparent', outline: 'none', flex: 1, minWidth: 0, fontSize: 15 }} />
          </label>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="label">Rappels</span>
        <div style={{ display: 'flex', gap: 8 }}>
          {INTENSITIES.map((i) => (
            <button key={i.id} className="chip" aria-pressed={d.intensity === i.id} onClick={() => set({ intensity: i.id })}>{i.label}</button>
          ))}
        </div>
      </div>

      {showNotes ? (
        <label style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="label">Note</span>
          <textarea className="field" value={d.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Lien, contexte, détail à ne pas oublier…" />
        </label>
      ) : (
        <button onClick={() => setShowNotes(true)} style={{ alignSelf: 'flex-start', border: 0, background: 'transparent', padding: 0, color: 'var(--muted)', fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Icon name="notes" size={16} /> Ajouter une note
        </button>
      )}

      {error && <span style={{ color: 'var(--accent)', fontSize: 14 }} role="alert">{error}</span>}
      <Btn3d label={task ? 'Enregistrer' : 'Ajouter la tâche'} icon={task ? 'check' : 'plus'} onClick={submit} disabled={busy} />
    </Sheet>
  );
}
