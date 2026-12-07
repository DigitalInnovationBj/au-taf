import Icon, { type IconName } from './Icon';

export function Ticks({ n, color = 'var(--lime)', off = 'var(--grey)' }: { n: number; color?: string; off?: string }) {
  return (
    <span className="ticks" aria-label={`${n} sur 4`}>
      {[0, 1, 2, 3].map((i) => (
        <i key={i} style={{ height: 4 + i * 2, background: i < n ? color : off }} />
      ))}
    </span>
  );
}

export function Btn3d({ label, icon, ghost, onClick, disabled, type = 'button', style }: { label: string; icon?: IconName; ghost?: boolean; onClick?: () => void; disabled?: boolean; type?: 'button' | 'submit'; style?: React.CSSProperties }) {
  return (
    <button type={type} className={`btn3d${ghost ? ' ghost' : ''}`} onClick={onClick} disabled={disabled} style={style}>
      <span>
        {icon && <Icon name={icon} size={20} stroke={ghost ? 1.75 : 2.2} />}
        {label}
      </span>
    </button>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="switch" onClick={() => onChange(!on)} />;
}

export function Initials({ name, size = 24 }: { name: string | null; size?: number }) {
  const ini = (name ?? '?')
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
  return (
    <span style={{ width: size, height: size, borderRadius: size / 2, background: 'var(--soft)', color: 'var(--accent)', fontSize: size * 0.4, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>
      {ini || '?'}
    </span>
  );
}

export function Sheet({ onClose, children, label }: { onClose: () => void; children: React.ReactNode; label: string }) {
  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label}>
        <div className="handle" />
        {children}
      </div>
    </>
  );
}

export function SheetHead({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <h2 className="display" style={{ fontSize: 28 }}>{title}</h2>
      <button className="round" style={{ width: 36, height: 36, background: 'var(--soft)', border: 0 }} onClick={onClose} aria-label="Fermer">
        <Icon name="x" size={16} stroke={2.2} />
      </button>
    </div>
  );
}

/** Chiffres qui défilent quand ils changent. */
export function Rolling({ text }: { text: string }) {
  return (
    <span className="rolling num" aria-label={text}>
      {text.split('').map((c, i) => (
        <span key={`${i}-${c}`} className={/\d/.test(c) ? 'roll' : undefined} aria-hidden="true">{c}</span>
      ))}
    </span>
  );
}
