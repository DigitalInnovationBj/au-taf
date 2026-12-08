'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { rememberPin } from '@/lib/offline';
import { INTENSITIES, type Settings } from '@/lib/types';
import Icon from './Icon';
import { Btn3d, Sheet, SheetHead, Switch } from './ui';

export type ThemeChoice = 'system' | 'light' | 'dark';
export type PushState = 'unsupported' | 'needs-install' | 'denied' | 'off' | 'on';

type Props = {
  settings: Settings;
  theme: ThemeChoice;
  push: PushState;
  onTheme: (t: ThemeChoice) => void;
  onChange: (patch: Partial<Settings>) => void;
  onEnablePush: () => void;
  onTestPush: () => void;
  onInstall: () => void;
  onLock: () => void;
  toast: (m: string) => void;
};

const pushText: Record<PushState, string> = {
  unsupported: 'Non disponibles sur ce navigateur',
  'needs-install': 'Installe d’abord l’app sur l’écran d’accueil',
  denied: 'Refusées : à réactiver dans les réglages de l’iPhone',
  off: 'Pas encore activées sur cet appareil',
  on: 'Activées sur cet appareil',
};

export default function SettingsScreen({ settings: s, theme, push, onTheme, onChange, onEnablePush, onTestPush, onInstall, onLock, toast }: Props) {
  const [pinSheet, setPinSheet] = useState(false);
  const row = (t: string, sub: string, right: React.ReactNode) => (
    <div className="row"><div className="txt"><span className="t">{t}</span><span className="s">{sub}</span></div>{right}</div>
  );
  const group = (title: string, children: React.ReactNode) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span className="group-title">{title}</span>
      <div style={{ padding: '2px 16px', borderRadius: 20, background: 'var(--card)' }}>{children}</div>
    </div>
  );
  const seg = <T extends string>(items: { id: T; label: string }[], value: T, set: (v: T) => void) => (
    <div className="seg on-card">
      {items.map((i) => (
        <button key={i.id} aria-pressed={value === i.id} onClick={() => set(i.id)} style={{ minHeight: 40, fontSize: 14 }}>{i.label}</button>
      ))}
    </div>
  );
  const chevron = (v: string) => <span style={{ fontSize: 14, color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 4 }}>{v}<Icon name="right" size={16} /></span>;
  const hourLabel = (h: number) => `${String(h).padStart(2, '0')}:00`;

  return (
    <div className="screen">
      <h1 className="display" style={{ fontSize: 36 }}>Réglages</h1>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="group-title">Apparence</span>
        {seg<ThemeChoice>([{ id: 'system', label: 'Auto' }, { id: 'light', label: 'Clair' }, { id: 'dark', label: 'Sombre' }], theme, onTheme)}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="group-title">Intensité par défaut</span>
        {seg(INTENSITIES, s.intensity, (v) => onChange({ intensity: v }))}
      </div>

      {group('Escalade', <>
        {row('J-3 et J-1', 'À 9:00, et la veille à 18:00', <Switch label="J-3 et J-1" on={s.prealerts} onChange={(v) => onChange({ prealerts: v })} />)}
        {row('Jour J', 'Selon l’intensité de la tâche', <Switch label="Jour J" on={s.dayof} onChange={(v) => onChange({ dayof: v })} />)}
        {row('En retard', 'Jusqu’à ce que ce soit coché', <Switch label="En retard" on={s.late} onChange={(v) => onChange({ late: v })} />)}
        {row('Silence la nuit', `${hourLabel(s.silenceFrom)} – ${hourLabel(s.silenceTo)}`, <Switch label="Silence la nuit" on={s.silence} onChange={(v) => onChange({ silence: v })} />)}
        {row('Récap du matin', `Chaque jour à ${hourLabel(s.recapHour)}`, <Switch label="Récap du matin" on={s.recap} onChange={(v) => onChange({ recap: v })} />)}
      </>)}

      {group('Règles', <>
        {row('Reports max par tâche', 'Ensuite, plus de répit', (
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button className="round" style={{ width: 34, height: 34, background: 'var(--soft)', border: 0 }} aria-label="Moins" onClick={() => onChange({ maxPostpones: Math.max(0, s.maxPostpones - 1) })}>–</button>
            <span className="display num" style={{ fontSize: 20, width: 20, textAlign: 'center' }}>{s.maxPostpones}</span>
            <button className="round" style={{ width: 34, height: 34, background: 'var(--soft)', border: 0 }} aria-label="Plus" onClick={() => onChange({ maxPostpones: Math.min(10, s.maxPostpones + 1) })}>+</button>
          </span>
        ))}
      </>)}

      {group('Notifications', <>
        {row('Notifications', pushText[push], push === 'on' ? (
          <button className="chip" style={{ height: 34, background: 'var(--lime)', color: 'var(--on-lime)', border: 0, fontWeight: 600 }} onClick={onTestPush}><Icon name="send" size={15} stroke={2} />Tester</button>
        ) : push === 'off' ? (
          <button className="chip" style={{ height: 34, background: 'var(--lime)', color: 'var(--on-lime)', border: 0, fontWeight: 600 }} onClick={onEnablePush}><Icon name="bell" size={15} stroke={2} />Activer</button>
        ) : push === 'needs-install' ? (
          <button className="chip" style={{ height: 34 }} onClick={onInstall}>Voir comment</button>
        ) : null)}
        <button className="row-btn press" onClick={onInstall}>
          <div className="txt"><span className="t">Installer sur l’iPhone</span><span className="s">Le guide en trois gestes</span></div>{chevron('')}
        </button>
      </>)}

      {group('Sécurité', <>
        {row('Code à chaque ouverture', 'Redemandé quand tu rouvres l’app', <Switch label="Code à chaque ouverture" on={s.lockOnOpen} onChange={(v) => onChange({ lockOnOpen: v })} />)}
        <div className={`expand${s.lockOnOpen ? ' open' : ''}`}>
          <div>
            <div className="row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10, borderTop: '1px solid var(--line)' }}>
              <div className="txt"><span className="t">Verrouiller après</span><span className="s">Temps en arrière-plan avant de redemander le code</span></div>
              <div className="seg">
                {[[0, 'Immédiatement'], [60, '1 min'], [300, '5 min']].map(([v, l]) => (
                  <button key={v} aria-pressed={s.lockAfter === v} onClick={() => onChange({ lockAfter: v as number })} style={{ minHeight: 38, fontSize: 13 }}>{l}</button>
                ))}
              </div>
            </div>
          </div>
        </div>
        <button className="row-btn press" onClick={() => setPinSheet(true)}>
          <div className="txt"><span className="t">Code PIN</span><span className="s">Changer le code</span></div>{chevron('')}
        </button>
        <button className="row-btn press" onClick={onLock}>
          <div className="txt"><span className="t">Verrouiller</span><span className="s">Redemander le code sur cet appareil</span></div><Icon name="lock" size={18} color="var(--muted)" />
        </button>
      </>)}

      <p style={{ margin: 0, fontSize: 12, color: 'var(--dim)', textAlign: 'center' }}>Fuseau horaire : {s.timezone}</p>

      {pinSheet && <PinChange onClose={() => setPinSheet(false)} onDone={() => { setPinSheet(false); toast('Code modifié'); }} />}
    </div>
  );
}

function PinChange({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [current, setCurrent] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const ok = /^\d{4}$/.test(current) && /^\d{4}$/.test(pin);
  const submit = async () => {
    try {
      await api('/api/pin', { body: { action: 'change', current, pin } });
      await rememberPin(pin);
      onDone();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const f = (label: string, v: string, set: (v: string) => void) => (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span className="label">{label}</span>
      <input className="field num" inputMode="numeric" type="password" maxLength={4} value={v} onChange={(e) => set(e.target.value.replace(/\D/g, '').slice(0, 4))} style={{ letterSpacing: '0.5em', fontSize: 20 }} />
    </label>
  );
  return (
    <Sheet onClose={onClose} label="Changer le code">
      <SheetHead title="Changer le code" onClose={onClose} />
      {f('Code actuel', current, setCurrent)}
      {f('Nouveau code', pin, setPin)}
      {error && <span style={{ color: 'var(--accent)', fontSize: 14 }} role="alert">{error}</span>}
      <Btn3d label="Enregistrer" icon="check" onClick={submit} disabled={!ok} />
    </Sheet>
  );
}
