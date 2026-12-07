import Icon, { type IconName } from './Icon';
import Logo from './Logo';
import { Btn3d } from './ui';

export default function Install({ installed, onEnable, onBack }: { installed: boolean; onEnable: () => void; onBack: () => void }) {
  const step = (n: number, t: string, s: string, icon: IconName, color: string) => (
    <div className="card" style={{ padding: 16, display: 'flex', gap: 14, alignItems: 'center' }}>
      <span className="display" style={{ width: 34, height: 34, borderRadius: 17, background: 'var(--lime)', color: 'var(--on-lime)', fontSize: 17, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>{n}</span>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 3 }}>
        <span style={{ fontSize: 15, fontWeight: 600 }}>{t}</span>
        <span style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.4 }}>{s}</span>
      </div>
      <div style={{ width: 60, height: 60, borderRadius: 16, background: 'var(--soft)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>
        <Icon name={icon} size={28} color={color} />
      </div>
    </div>
  );
  return (
    <div className="screen" style={{ paddingBottom: 'calc(var(--safe-bottom) + 150px)' }}>
      <button className="round" onClick={onBack} aria-label="Retour"><Icon name="left" size={20} /></button>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <Logo size={60} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="eyebrow">iOS 16.4 ou plus</span>
          <span style={{ fontSize: 13, color: 'var(--muted)' }}>Ouvre cette page dans Safari</span>
        </div>
      </div>
      <h1 className="display" style={{ fontSize: 34, lineHeight: 1.05 }}>Installe-la sur ton iPhone.</h1>
      <p style={{ margin: 0, fontSize: 15, color: 'var(--muted)', lineHeight: 1.45 }}>
        Sans installation, iOS bloque les notifications. Trois gestes et l’app peut te relancer jusqu’à ce que ce soit fait. Sur PC, utilise le bouton « Installer » de Chrome ou Edge dans la barre d’adresse.
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {step(1, 'Touche Partager', 'Le bouton en bas de Safari.', 'share', '#4d9fff')}
        {step(2, 'Sur l’écran d’accueil', 'Fais défiler le menu, puis Ajouter.', 'squarePlus', 'var(--ink)')}
        {step(3, 'Autorise les notifications', 'Ouvre l’app depuis son icône et accepte.', 'bell', 'var(--accent)')}
      </div>
      <div style={{ position: 'fixed', left: '50%', transform: 'translateX(-50%)', width: '100%', maxWidth: 460, bottom: 0, padding: '16px 20px calc(var(--safe-bottom) + 22px)', display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center', background: 'linear-gradient(to bottom, transparent, var(--bg) 35%)' }}>
        <Btn3d label={installed ? 'Activer les rappels' : 'Une fois installée, active les rappels'} icon="bell" onClick={onEnable} disabled={!installed} />
        <button onClick={onBack} style={{ border: 0, background: 'none', color: 'var(--muted)', fontSize: 14 }}>Plus tard</button>
      </div>
    </div>
  );
}
