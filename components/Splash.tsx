import Logo from './Logo';

export default function Splash({ error, onRetry }: { error?: string; onRetry?: () => void }) {
  return (
    <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 28, position: 'relative', padding: 24 }}>
      <div style={{ position: 'absolute', width: 360, height: 360, borderRadius: 180, background: 'radial-gradient(circle, rgba(211,255,1,0.10), rgba(211,255,1,0) 65%)' }} />
      <div style={{ position: 'relative' }}><Logo size={128} /></div>
      <h1 className="display" style={{ position: 'relative', fontSize: 30 }}>Au taf.</h1>
      <div style={{ position: 'absolute', bottom: 'calc(var(--safe-bottom) + 64px)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, textAlign: 'center' }}>
        {error ? (
          <>
            <span style={{ fontSize: 14, color: 'var(--muted)', maxWidth: 300 }}>{error}</span>
            <button className="chip" onClick={onRetry}>Réessayer</button>
          </>
        ) : (
          <>
            <div style={{ width: 64, height: 4, borderRadius: 2, background: 'var(--soft)', overflow: 'hidden' }}>
              <div style={{ width: 38, height: 4, borderRadius: 2, background: 'var(--lime)', animation: 'load 1s ease-in-out infinite alternate' }} />
            </div>
            <span style={{ fontSize: 12, color: 'var(--dim)', letterSpacing: '0.04em' }}>Synchronisation des tâches</span>
          </>
        )}
      </div>
      <style>{`@keyframes load{from{transform:translateX(-26px)}to{transform:translateX(52px)}}`}</style>
    </div>
  );
}
