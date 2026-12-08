'use client';
import { useEffect, useState } from 'react';
import Icon from './Icon';
import Logo from './Logo';
import { api } from '@/lib/api';
import { checkPinOffline, hasOfflinePin, isNetworkError } from '@/lib/offline';

export default function PinScreen({ setup, onDone }: { setup: boolean; onDone: (pin: string) => void }) {
  const [pin, setPin] = useState('');
  const [first, setFirst] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);

  const title = setup ? (first ? 'Confirme-le.' : 'Choisis un code.') : 'Ton code.';
  const sub = setup ? (first ? 'Les mêmes 4 chiffres.' : '4 chiffres pour verrouiller l’app.') : '4 chiffres, et on se remet au boulot.';

  const fail = (msg: string) => {
    setError(msg);
    setShake(true);
    navigator.vibrate?.(120);
    setTimeout(() => setShake(false), 400);
    setPin('');
  };

  useEffect(() => {
    if (pin.length !== 4 || busy) return;
    (async () => {
      if (setup && !first) {
        setFirst(pin);
        setPin('');
        return;
      }
      if (setup && first !== pin) {
        setFirst(null);
        fail('Les deux codes ne correspondent pas.');
        return;
      }
      setBusy(true);
      try {
        await api('/api/pin', { body: { action: setup ? 'setup' : 'unlock', pin } });
        onDone(pin);
      } catch (e) {
        if (isNetworkError(e) && !setup) {
          // Pas de connexion : vérification avec l'empreinte gardée sur l'appareil.
          if (!hasOfflinePin()) fail('Pas de connexion. Saisis ton code une première fois en ligne.');
          else if (await checkPinOffline(pin)) onDone(pin);
          else fail('Mauvais code');
        } else fail(isNetworkError(e) ? 'Connexion requise pour créer le code.' : (e as Error).message);
      } finally {
        setBusy(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin]);

  const press = (d: string) => {
    setError('');
    setPin((p) => (p.length < 4 ? p + d : p));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      if (e.key === 'Backspace') setPin((p) => p.slice(0, -1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const key = (d: string) => (
    <button key={d} onClick={() => press(d)} style={{ width: 78, height: 78, borderRadius: 39, border: '1px solid var(--line)', background: 'var(--card)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <span className="display" style={{ fontSize: 30 }}>{d}</span>
    </button>
  );

  return (
    <div className="screen" style={{ alignItems: 'center', paddingTop: 'calc(var(--safe-top) + 72px)', gap: 26 }}>
      <Logo size={72} />
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, textAlign: 'center' }}>
        <h1 className="display" style={{ fontSize: 34 }}>{title}</h1>
        <p style={{ margin: 0, fontSize: 15, color: error ? 'var(--accent)' : 'var(--muted)' }} aria-live="polite">{error || sub}</p>
      </div>
      <div style={{ display: 'flex', gap: 18, padding: '6px 0', animation: shake ? 'shake .35s' : undefined }} aria-label={`${pin.length} chiffres saisis sur 4`}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} style={i < pin.length ? { width: 16, height: 16, borderRadius: 8, background: 'var(--lime)', boxShadow: '0 0 14px rgba(211,255,1,.5)' } : { width: 16, height: 16, borderRadius: 8, border: '2px solid var(--grey)' }} />
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 78px)', gap: '18px 26px', marginTop: 10 }}>
        {'123456789'.split('').map(key)}
        <span />
        {key('0')}
        <button aria-label="Effacer" onClick={() => setPin((p) => p.slice(0, -1))} style={{ width: 78, height: 78, borderRadius: 39, border: 0, background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)' }}>
          <Icon name="backspace" size={26} />
        </button>
      </div>
      {setup && first && (
        <button onClick={() => { setFirst(null); setPin(''); }} style={{ border: 0, background: 'none', color: 'var(--muted)', fontSize: 14 }}>Recommencer</button>
      )}
      <style>{`@keyframes shake{20%,60%{transform:translateX(-8px)}40%,80%{transform:translateX(8px)}}`}</style>
    </div>
  );
}
