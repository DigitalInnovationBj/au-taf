'use client';
import { useEffect, useState } from 'react';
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

      <ClaudeConnector toast={toast} />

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

/** URL du connecteur à coller dans Claude (Réglages → Connecteurs → Ajouter un connecteur personnalisé). */
function ClaudeConnector({ toast }: { toast: (m: string) => void }) {
  const [key, setKey] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  useEffect(() => {
    api<{ key: string }>('/api/connecteur').then((r) => setKey(r.key)).catch(() => setFailed(true));
  }, []);
  const url = key ? `${location.origin}/api/mcp/${key}` : '';
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast('Lien copié. Colle-le dans Claude.');
    } catch {
      toast('Copie impossible : sélectionne le lien à la main');
    }
  };
  const reset = async () => {
    try {
      const r = await api<{ key: string }>('/api/connecteur', { method: 'POST' });
      setKey(r.key);
      setConfirmReset(false);
      toast('Nouveau lien créé. Mets-le à jour dans Claude.');
    } catch (e) {
      toast((e as Error).message);
    }
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span className="group-title">Claude</span>
      <div style={{ padding: 16, borderRadius: 20, background: 'var(--card)', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <span style={{ width: 40, height: 40, borderRadius: 20, background: 'var(--accent-bg)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>
            <Icon name="sparkles" size={20} stroke={1.9} />
          </span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <span style={{ fontSize: 15, fontWeight: 600 }}>Connecteur Claude</span>
            <span style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.45 }}>
              Claude ajoute, modifie et coche tes tâches pendant vos discussions, et t’envoie des rappels personnalisés.
            </span>
          </div>
        </div>
        <div className="num" style={{ padding: '12px 14px', borderRadius: 14, background: 'var(--soft)', fontSize: 12.5, color: 'var(--muted)', wordBreak: 'break-all', lineHeight: 1.45, userSelect: 'all' }}>
          {key ? url : failed ? 'Lien indisponible hors connexion' : 'Chargement…'}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="chip" disabled={!key} onClick={copy} style={{ flex: 1, justifyContent: 'center', height: 40, background: 'var(--lime)', color: 'var(--on-lime)', border: 0, fontWeight: 600 }}>
            <Icon name="copy" size={16} stroke={2} />Copier le lien
          </button>
          <button className="chip" disabled={!key} onClick={() => (confirmReset ? reset() : setConfirmReset(true))} style={{ height: 40, ...(confirmReset ? { borderColor: 'var(--accent-line)', color: 'var(--accent)' } : {}) }}>
            <Icon name="rotate" size={16} stroke={2} />{confirmReset ? 'Confirmer' : 'Nouveau lien'}
          </button>
        </div>
        <span style={{ fontSize: 12, color: 'var(--dim)', lineHeight: 1.45 }}>
          Ce lien donne accès à tes tâches : ne le partage pas. « Nouveau lien » désactive l’ancien.
        </span>
      </div>
    </div>
  );
}
