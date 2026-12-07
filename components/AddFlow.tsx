'use client';
import { useRef, useState } from 'react';
import { dayLabel } from '@/lib/format';
import { addLocalDays, partsIn, zoned } from '@/lib/time';
import { IMPORTANCE, INTENSITIES, PRIORITY, type Client, type Intensity, type Settings, type Task } from '@/lib/types';
import DateTimePicker, { quickPicks } from './DateTimePicker';
import Icon from './Icon';
import { Btn3d, Initials, Ticks } from './ui';

export type Draft = {
  title: string;
  clientId: number | null;
  importance: number;
  priority: number;
  deadline: Date;
  intensity: Intensity;
  notes: string;
};

type Step = 'what' | 'who' | 'when' | 'weight' | 'urgency' | 'recap';
const STEPS: Step[] = ['what', 'who', 'when', 'weight', 'urgency', 'recap'];

const WEIGHT_HINTS = ['Ça peut attendre sans conséquence', 'Une tâche normale', 'Ça compte vraiment', 'Si ça rate, ça coûte cher'];
const URGENCY_HINTS = ['Aucune pression pour l’instant', 'Dans les prochains jours', 'À traiter rapidement', 'À faire tout de suite'];

type Props = {
  task?: Task;
  initial?: Partial<Draft>;
  transcript?: string;
  clients: Client[];
  settings: Settings;
  onClose: () => void;
  onSave: (d: Draft) => Promise<void>;
  onCreateClient: (name: string) => Promise<Client | null>;
  onVoice: () => void;
};

export default function AddFlow({ task, initial, transcript, clients, settings, onClose, onSave, onCreateClient, onVoice }: Props) {
  const tz = settings.timezone;
  const [now] = useState(() => new Date());
  const [d, setD] = useState<Draft>(() => {
    if (task) return { title: task.title, clientId: task.clientId, importance: task.importance, priority: task.priority, deadline: new Date(task.deadline), intensity: task.intensity, notes: task.notes };
    const p = partsIn(now, tz);
    const tonight = zoned(p.y, p.m, p.d, 18, 0, tz);
    const deadline = tonight.getTime() - now.getTime() > 2 * 3_600_000 ? tonight : addLocalDays(tonight, 1, tz);
    return { title: '', clientId: null, importance: 2, priority: 2, deadline, intensity: settings.intensity, notes: '', ...initial };
  });
  const startAtRecap = Boolean(task || transcript);
  const [step, setStep] = useState<Step>(startAtRecap ? 'recap' : 'what');
  const [dir, setDir] = useState<'next' | 'prev'>('next');
  const [fromRecap, setFromRecap] = useState(startAtRecap);
  const [newClient, setNewClient] = useState<string | null>(null);
  const [showNotes, setShowNotes] = useState(Boolean(d.notes));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));
  const idx = STEPS.indexOf(step);

  const go = (s: Step) => {
    setDir(STEPS.indexOf(s) >= idx ? 'next' : 'prev');
    setError('');
    setStep(s);
  };
  const next = () => go(fromRecap ? 'recap' : STEPS[Math.min(idx + 1, STEPS.length - 1)]);
  const closes = (step === 'recap' && startAtRecap) || (step === 'what' && !fromRecap);
  const back = () => {
    if (closes) return onClose();
    if (step === 'recap') return go('urgency');
    if (fromRecap) return go('recap');
    go(STEPS[idx - 1]);
  };
  const editFromRecap = (s: Step) => {
    setFromRecap(true);
    go(s);
  };
  const pick = (patch: Partial<Draft>) => {
    set(patch);
    navigator.vibrate?.(10);
    setTimeout(next, 160);
  };

  const addClient = async () => {
    const name = newClient?.trim();
    if (!name) return setNewClient(null);
    const c = await onCreateClient(name);
    setNewClient(null);
    if (c) pick({ clientId: c.id });
  };

  const submit = async () => {
    if (!d.title.trim()) return editFromRecap('what');
    if (d.deadline.getTime() < Date.now() && !task) return setError('La deadline est déjà passée.');
    setBusy(true);
    try {
      await onSave({ ...d, title: d.title.trim() });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const clientName = d.clientId === null ? 'Moi' : (clients.find((c) => c.id === d.clientId)?.name ?? 'Moi');
  const titles: Record<Step, string> = {
    what: 'Quoi ?',
    who: 'Pour qui ?',
    when: 'Pour quand ?',
    weight: 'Ça pèse combien ?',
    urgency: 'Ça presse ?',
    recap: task ? 'Modifier' : 'On récapitule.',
  };

  const choice = (n: number, label: string, hint: string, on: boolean, onClick: () => void, i: number, ticks?: boolean) => (
    <button key={label} className="choice press" aria-pressed={on} onClick={onClick} style={{ ['--i' as string]: i }}>
      {ticks ? <Ticks n={n} color={on ? '#111' : 'var(--lime)'} off={on ? 'rgba(0,0,0,.18)' : 'var(--grey)'} /> : null}
      <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2, textAlign: 'left' }}>
        <span style={{ fontSize: 17, fontWeight: 600 }}>{label}</span>
        <span style={{ fontSize: 13, opacity: 0.75 }}>{hint}</span>
      </span>
      <span className="display" style={{ fontSize: 26, opacity: on ? 1 : 0.35 }}>{n}</span>
    </button>
  );

  const recapRow = (label: string, value: React.ReactNode, s: Step, i: number) => (
    <button className="recap-row press" onClick={() => editFromRecap(s)} style={{ ['--i' as string]: i }}>
      <span style={{ fontSize: 13, color: 'var(--muted)', width: 86, flex: 'none', textAlign: 'left' }}>{label}</span>
      <span style={{ flex: 1, fontSize: 15, fontWeight: 600, textAlign: 'left', display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>{value}</span>
      <Icon name="right" size={16} color="var(--dim)" />
    </button>
  );

  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className="sheet flow" role="dialog" aria-modal="true" aria-label={task ? 'Modifier la tâche' : 'Nouvelle tâche'}>
        <div className="handle" />
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="round" style={{ width: 36, height: 36, background: 'var(--soft)', border: 0 }} onClick={back} aria-label={closes ? 'Fermer' : 'Retour'}>
            <Icon name={closes ? 'x' : 'left'} size={16} stroke={2.2} />
          </button>
          {!task && (
            <div className="progress" aria-label={`Étape ${idx + 1} sur ${STEPS.length}`}>
              {STEPS.map((s, i) => <i key={s} className={i <= idx ? 'on' : undefined} />)}
            </div>
          )}
        </div>

        <div key={step} className={`flow-step ${dir}`}>
          <h2 className="display" style={{ fontSize: 34 }}>{titles[step]}</h2>

          {step === 'what' && (
            <>
              <textarea
                ref={titleRef}
                className="big-input"
                value={d.title}
                onChange={(e) => set({ title: e.target.value.replace(/\n/g, '') })}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), d.title.trim() && next())}
                placeholder="Ex. Livrer la maquette de la home"
                autoFocus
                rows={3}
                enterKeyHint="next"
              />
              <button className="voice-cta press" onClick={onVoice}>
                <span className="voice-dot"><Icon name="mic" size={20} stroke={2} /></span>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 2, textAlign: 'left' }}>
                  <span style={{ fontWeight: 600 }}>Dicter plutôt</span>
                  <span style={{ fontSize: 13, color: 'var(--muted)' }}>Tâche, client et deadline en une phrase</span>
                </span>
              </button>
              <div style={{ flex: 1 }} />
              <Btn3d label="Suivant" icon="right" onClick={next} disabled={!d.title.trim()} />
            </>
          )}

          {step === 'who' && (
            <div className="stagger" style={{ display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto', margin: '0 -4px', padding: '0 4px' }}>
              {[{ id: null as number | null, name: 'Moi' }, ...clients].map((c, i) => (
                <button key={c.id ?? 'me'} className="choice press" aria-pressed={d.clientId === c.id} onClick={() => pick({ clientId: c.id })} style={{ ['--i' as string]: i }}>
                  <Initials name={c.name} size={36} />
                  <span style={{ flex: 1, textAlign: 'left', fontSize: 17, fontWeight: 600 }}>{c.name}</span>
                  {d.clientId === c.id && <Icon name="check" size={20} stroke={2.4} />}
                </button>
              ))}
              {newClient === null ? (
                <button className="choice press dashed" onClick={() => setNewClient('')} style={{ ['--i' as string]: clients.length + 1 }}>
                  <span style={{ width: 36, height: 36, borderRadius: 18, border: '1.5px dashed var(--grey)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="plus" size={18} /></span>
                  <span style={{ flex: 1, textAlign: 'left', fontSize: 17, fontWeight: 600, color: 'var(--muted)' }}>Nouveau client</span>
                </button>
              ) : (
                <div style={{ display: 'flex', gap: 8 }}>
                  <input className="field" autoFocus value={newClient} placeholder="Nom du client" onChange={(e) => setNewClient(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addClient()} />
                  <button className="chip" style={{ height: 52, padding: '0 18px', background: 'var(--lime)', color: 'var(--on-lime)', border: 0, fontWeight: 600 }} onClick={addClient}>OK</button>
                </div>
              )}
            </div>
          )}

          {step === 'when' && (
            <>
              <div style={{ display: 'flex', gap: 6, overflowX: 'auto', margin: '0 -20px', padding: '2px 20px', scrollbarWidth: 'none' }}>
                {quickPicks(now, tz).map(([l, at]) => (
                  <button key={l} className="chip press" style={{ height: 34, fontSize: 13, flex: 'none' }} aria-pressed={Math.abs(at.getTime() - d.deadline.getTime()) < 60_000} onClick={() => set({ deadline: at })}>{l}</button>
                ))}
              </div>
              <DateTimePicker value={d.deadline} onChange={(deadline) => set({ deadline })} now={now} tz={tz} />
              <div style={{ flex: 1 }} />
              <Btn3d label="Valider" icon="check" onClick={next} disabled={d.deadline.getTime() < Date.now() && !task} />
            </>
          )}

          {step === 'weight' && (
            <div className="stagger" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {IMPORTANCE.map((l, i) => choice(i + 1, l, WEIGHT_HINTS[i], d.importance === i + 1, () => pick({ importance: i + 1 }), i, true))}
            </div>
          )}

          {step === 'urgency' && (
            <div className="stagger" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {PRIORITY.map((l, i) => choice(i + 1, l, URGENCY_HINTS[i], d.priority === i + 1, () => pick({ priority: i + 1 }), i, true))}
            </div>
          )}

          {step === 'recap' && (
            <>
              {transcript && (
                <div style={{ padding: '10px 12px', borderRadius: 14, background: 'var(--accent-bg)', display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13, color: 'var(--muted)', lineHeight: 1.4 }}>
                  <Icon name="mic" size={16} color="var(--accent)" />
                  <span>« {transcript} »</span>
                </div>
              )}
              <div className="card stagger" style={{ padding: '4px 16px', background: 'var(--soft)' }}>
                {recapRow('Tâche', <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.title || '—'}</span>, 'what', 0)}
                {recapRow('Pour', <><Initials name={clientName} size={22} />{clientName}</>, 'who', 1)}
                {recapRow('Deadline', <span className="num">{dayLabel(d.deadline, now, tz)}</span>, 'when', 2)}
                {recapRow('Importance', <><Ticks n={d.importance} />{IMPORTANCE[d.importance - 1]}</>, 'weight', 3)}
                {recapRow('Priorité', <><Ticks n={d.priority} color="var(--ink)" />{PRIORITY[d.priority - 1]}</>, 'urgency', 4)}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span className="label">Rappels</span>
                <div className="seg">
                  {INTENSITIES.map((i) => (
                    <button key={i.id} aria-pressed={d.intensity === i.id} onClick={() => set({ intensity: i.id })} style={{ minHeight: 40, fontSize: 14 }}>{i.label}</button>
                  ))}
                </div>
              </div>
              {showNotes ? (
                <textarea className="field" value={d.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Lien, contexte, détail à ne pas oublier…" autoFocus={!d.notes} style={{ minHeight: 72 }} />
              ) : (
                <button onClick={() => setShowNotes(true)} style={{ alignSelf: 'flex-start', border: 0, background: 'transparent', padding: 0, color: 'var(--muted)', fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Icon name="notes" size={16} /> Ajouter une note
                </button>
              )}
              <div style={{ flex: 1 }} />
              {error && <span style={{ color: 'var(--accent)', fontSize: 14 }} role="alert">{error}</span>}
              <Btn3d label={task ? 'Enregistrer' : 'Ajouter la tâche'} icon={task ? 'check' : 'plus'} onClick={submit} disabled={busy} />
            </>
          )}
        </div>
      </div>
    </>
  );
}
