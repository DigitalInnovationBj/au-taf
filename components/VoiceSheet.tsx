'use client';
import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { Btn3d, Sheet, SheetHead } from './ui';

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

function getRecognition(): Recognition | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  const C = w.SpeechRecognition || w.webkitSpeechRecognition;
  return C ? new C() : null;
}

export default function VoiceSheet({ onClose, onResult }: { onClose: () => void; onResult: (text: string) => void }) {
  const [supported, setSupported] = useState(true);
  const [listening, setListening] = useState(false);
  const [text, setText] = useState('');
  const [interim, setInterim] = useState('');
  const [error, setError] = useState('');
  const rec = useRef<Recognition | null>(null);
  const finalText = useRef('');

  const start = () => {
    const r = getRecognition();
    if (!r) {
      setSupported(false);
      return;
    }
    setError('');
    finalText.current = text ? `${text} ` : '';
    r.lang = 'fr-FR';
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let live = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalText.current += res[0].transcript + ' ';
        else live += res[0].transcript;
      }
      setText(finalText.current.trim());
      setInterim(live);
    };
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        setError('Micro refusé. Autorise-le dans les réglages, ou utilise le micro du clavier ci-dessous.');
        setSupported(false);
      } else if (e.error !== 'no-speech' && e.error !== 'aborted') {
        setError('La dictée s’est coupée. Réessaie, ou tape le texte.');
      }
    };
    r.onend = () => {
      setListening(false);
      setInterim('');
    };
    rec.current = r;
    try {
      r.start();
      setListening(true);
      navigator.vibrate?.(30);
    } catch {
      setSupported(false);
    }
  };

  const stop = () => rec.current?.stop();

  useEffect(() => {
    if (!getRecognition()) setSupported(false);
    else start();
    return () => rec.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shown = [text, interim].filter(Boolean).join(' ');
  const done = () => {
    rec.current?.abort();
    if (shown.trim()) onResult(shown.trim());
  };

  return (
    <Sheet onClose={onClose} label="Dicter une tâche">
      <SheetHead title="Dicte ta tâche" onClose={onClose} />
      <p style={{ margin: 0, color: 'var(--muted)', fontSize: 14, lineHeight: 1.45 }}>
        Dis tout d’une traite : la tâche, le client, la deadline et si c’est urgent ou critique.
      </p>

      {supported ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, padding: '10px 0' }}>
          <button onClick={listening ? stop : start} aria-label={listening ? 'Arrêter la dictée' : 'Démarrer la dictée'} style={{ width: 96, height: 96, borderRadius: 48, border: 0, background: listening ? 'var(--lime)' : 'var(--soft)', color: listening ? 'var(--on-lime)' : 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: listening ? '0 0 0 10px rgba(211,255,1,.15), 0 0 0 22px rgba(211,255,1,.06)' : 'none', animation: listening ? 'listen 1.4s ease-in-out infinite' : undefined, transition: 'background .2s' }}>
            <Icon name="mic" size={38} stroke={2} />
          </button>
          <span style={{ fontSize: 13, color: listening ? 'var(--accent)' : 'var(--muted)', fontWeight: 600 }} aria-live="polite">
            {listening ? 'Je t’écoute… touche pour arrêter' : 'Touche le micro pour parler'}
          </span>
        </div>
      ) : (
        <div style={{ padding: '12px 14px', borderRadius: 16, background: 'var(--soft)', display: 'flex', gap: 10, alignItems: 'center', fontSize: 13, color: 'var(--muted)', lineHeight: 1.4 }}>
          <Icon name="mic" size={20} color="var(--accent)" />
          <span>Touche le champ ci-dessous, puis le micro du clavier de l’iPhone pour dicter.</span>
        </div>
      )}

      <textarea className="field" value={shown} onChange={(e) => { setText(e.target.value); finalText.current = e.target.value + ' '; setInterim(''); }} placeholder="Ex. Livrer la home de Lux Bois demain à 16 h, c’est urgent et critique" autoFocus={!supported} style={{ minHeight: 110 }} />

      {error && <span style={{ color: 'var(--accent)', fontSize: 13 }} role="alert">{error}</span>}
      <Btn3d label="Continuer" icon="check" onClick={done} disabled={!shown.trim()} />
    </Sheet>
  );
}
