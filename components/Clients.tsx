'use client';
import { useState } from 'react';
import { deadlineChip } from '@/lib/format';
import type { Client, Settings, Task } from '@/lib/types';
import Icon from './Icon';
import { Btn3d, Initials, Sheet, SheetHead } from './ui';

type Props = {
  clients: Client[];
  tasks: Task[];
  now: Date;
  settings: Settings;
  onOpenTask: (t: Task) => void;
  onCreate: (name: string) => Promise<Client | null>;
  onRename: (c: Client, name: string) => Promise<void>;
  onDelete: (c: Client) => Promise<void>;
};

export default function Clients({ clients, tasks, now, settings, onOpenTask, onCreate, onRename, onDelete }: Props) {
  const [editing, setEditing] = useState<Client | 'new' | null>(null);
  const week = now.getTime() + 7 * 86_400_000;
  const rows = [...clients, { id: 0, name: 'Moi' }].map((c) => {
    const own = tasks.filter((t) => (c.id === 0 ? t.clientId === null : t.clientId === c.id));
    const late = own.filter((t) => new Date(t.deadline) < now).length;
    const soon = own.filter((t) => { const d = new Date(t.deadline).getTime(); return d >= now.getTime() && d < week; }).length;
    return { c, own, late, soon, later: own.length - late - soon };
  });
  rows.sort((a, b) => b.late - a.late || b.own.length - a.own.length || a.c.name.localeCompare(b.c.name));
  const total = tasks.length;

  return (
    <div className="screen">
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span className="eyebrow">{clients.length} client{clients.length > 1 ? 's' : ''} · {total} tâche{total > 1 ? 's' : ''}</span>
          <h1 className="display" style={{ fontSize: 36 }}>Qui t’attend.</h1>
        </div>
        <button className="round" onClick={() => setEditing('new')} aria-label="Ajouter un client"><Icon name="plus" size={20} /></button>
      </header>

      <div style={{ display: 'flex', gap: 14, fontSize: 12, color: 'var(--muted)' }}>
        {[['var(--lime)', 'En retard'], ['var(--ink)', 'Cette semaine'], ['var(--grey)', 'Plus tard']].map(([c, l]) => (
          <span key={l} style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 10, height: 6, borderRadius: 3, background: c }} />{l}</span>
        ))}
      </div>

      {clients.length === 0 && (
        <div className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <span style={{ fontWeight: 600 }}>Enregistre tes clients</span>
          <span style={{ fontSize: 14, color: 'var(--muted)', lineHeight: 1.45 }}>Ils apparaîtront en un geste quand tu ajoutes une tâche, et la dictée les reconnaîtra par leur nom.</span>
          <Btn3d label="Ajouter un client" icon="plus" onClick={() => setEditing('new')} />
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {rows.filter((r) => r.c.id !== 0 || r.own.length > 0).map(({ c, own, late, soon, later }) => (
          <details key={c.id} className="card" style={{ padding: 16, borderColor: late ? 'var(--accent-line)' : undefined }}>
            <summary style={{ listStyle: 'none', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Initials name={c.name} size={44} />
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                  <span style={{ fontSize: 16, fontWeight: 600 }}>{c.name}</span>
                  <span style={{ fontSize: 13, color: 'var(--muted)' }}>
                    {own.length ? `${own.length} tâche${own.length > 1 ? 's' : ''}` : 'Aucune tâche'}
                    {late > 0 && <span style={{ color: 'var(--accent)' }}> · {late} en retard</span>}
                  </span>
                </div>
                {c.id !== 0 && (
                  <button className="round" style={{ width: 36, height: 36, background: 'var(--soft)', border: 0 }} aria-label={`Modifier ${c.name}`} onClick={(e) => { e.preventDefault(); setEditing(c); }}>
                    <Icon name="pencil" size={16} />
                  </button>
                )}
              </div>
              {own.length > 0 && (
                <div style={{ display: 'flex', gap: 3 }}>
                  {late > 0 && <span style={{ flex: late, height: 6, borderRadius: 3, background: 'var(--lime)' }} />}
                  {soon > 0 && <span style={{ flex: soon, height: 6, borderRadius: 3, background: 'var(--ink)' }} />}
                  {later > 0 && <span style={{ flex: later, height: 6, borderRadius: 3, background: 'var(--grey)' }} />}
                </div>
              )}
            </summary>
            {own.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', marginTop: 12 }}>
                {own.map((t) => {
                  const chip = deadlineChip(t, now, settings.timezone);
                  return (
                    <button key={t.id} onClick={() => onOpenTask(t)} style={{ all: 'unset', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', gap: 10, padding: '10px 0', borderTop: '1px solid var(--line)', fontSize: 14 }}>
                      <span style={{ flex: 1 }}>{t.title}</span>
                      <span className="num" style={{ fontSize: 12, color: chip.tone === 'late' ? 'var(--accent)' : 'var(--muted)', flex: 'none' }}>{chip.text}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </details>
        ))}
      </div>

      {editing && (
        <ClientSheet
          client={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSave={async (name) => {
            if (editing === 'new') await onCreate(name);
            else await onRename(editing, name);
            setEditing(null);
          }}
          onDelete={editing === 'new' ? undefined : async () => { await onDelete(editing); setEditing(null); }}
        />
      )}
    </div>
  );
}

function ClientSheet({ client, onClose, onSave, onDelete }: { client: Client | null; onClose: () => void; onSave: (name: string) => Promise<void>; onDelete?: () => Promise<void> }) {
  const [name, setName] = useState(client?.name ?? '');
  const [confirm, setConfirm] = useState(false);
  return (
    <Sheet onClose={onClose} label={client ? 'Modifier le client' : 'Nouveau client'}>
      <SheetHead title={client ? 'Client' : 'Nouveau client'} onClose={onClose} />
      <label style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="label">Nom</span>
        <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. Lux Bois" autoFocus onKeyDown={(e) => e.key === 'Enter' && name.trim() && onSave(name.trim())} />
        <span style={{ fontSize: 12, color: 'var(--dim)' }}>Utilise le nom que tu prononces : la dictée le reconnaîtra.</span>
      </label>
      <Btn3d label="Enregistrer" icon="check" onClick={() => name.trim() && onSave(name.trim())} disabled={!name.trim()} />
      {onDelete && (
        <button onClick={() => (confirm ? onDelete() : setConfirm(true))} style={{ border: 0, background: 'none', color: confirm ? 'var(--accent)' : 'var(--muted)', fontSize: 14, fontWeight: 600, padding: 8 }}>
          {confirm ? 'Confirmer : ses tâches passeront « Sans client »' : 'Supprimer ce client'}
        </button>
      )}
    </Sheet>
  );
}
