import Icon from './Icon';

/** Petit indicateur en haut : hors ligne, synchronisation, synchronisé. */
export default function OfflineBadge({ online, pending, state }: { online: boolean; pending: number; state: 'idle' | 'syncing' | 'synced' }) {
  const visible = !online || state !== 'idle' || pending > 0;
  const label = !online
    ? `Hors ligne${pending ? ` · ${pending} modification${pending > 1 ? 's' : ''} en attente` : ''}`
    : state === 'syncing'
      ? 'Synchronisation…'
      : state === 'synced'
        ? 'Synchronisé'
        : `${pending} modification${pending > 1 ? 's' : ''} en attente`;
  return (
    <div className={`net-badge${visible ? ' show' : ''}${!online ? ' off' : ''}`} role="status" aria-live="polite" aria-hidden={!visible}>
      <span className={`net-dot${state === 'syncing' ? ' spin' : ''}`}>
        {state === 'synced' && online ? <Icon name="check" size={11} stroke={3} /> : null}
      </span>
      {label}
    </div>
  );
}
