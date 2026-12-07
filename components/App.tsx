'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { parseSpoken } from '@/lib/parse';
import { DEFAULT_SETTINGS, sortTasks, type Client, type Settings, type Task } from '@/lib/types';
import AddFlow, { type Draft } from './AddFlow';
import Clients from './Clients';
import Detail from './Detail';
import Home from './Home';
import Icon from './Icon';
import Install from './Install';
import PinScreen from './PinScreen';
import PostponeSheet from './PostponeSheet';
import Stats from './Stats';
import SettingsScreen, { type PushState, type ThemeChoice } from './SettingsScreen';
import Splash from './Splash';
import VoiceSheet from './VoiceSheet';

type Phase = 'boot' | 'setup' | 'locked' | 'ready' | 'error';
type View = 'home' | 'clients' | 'stats' | 'settings' | 'install';
type SheetState =
  | { kind: 'add'; initial?: Partial<Draft>; transcript?: string }
  | { kind: 'edit'; task: Task }
  | { kind: 'postpone'; task: Task }
  | { kind: 'voice' }
  | null;

const THEME_KEY = 'autaf-theme';

function useNow(ms = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

function isStandalone() {
  if (typeof window === 'undefined') return false;
  return matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
}
const isIOS = () => typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent);

function b64ToBytes(b64: string) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export default function App() {
  const [phase, setPhase] = useState<Phase>('boot');
  const [bootError, setBootError] = useState('');
  const [tasks, setTasks] = useState<Task[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [view, setView] = useState<View>('home');
  const [detailId, setDetailId] = useState<number | null>(null);
  const [detailTask, setDetailTask] = useState<Task | null>(null);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [toastMsg, setToastMsg] = useState('');
  const [theme, setThemeState] = useState<ThemeChoice>('system');
  const [push, setPush] = useState<PushState>('off');
  const now = useNow();
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const toast = useCallback((m: string) => {
    setToastMsg(m);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(''), 2600);
  }, []);

  const onError = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && e.status === 401) setPhase('locked');
      else toast((e as Error).message || 'Erreur');
    },
    [toast],
  );

  // ---- Thème -------------------------------------------------------------
  const applyTheme = useCallback((t: ThemeChoice) => {
    const resolved = t === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : t;
    document.documentElement.dataset.theme = resolved;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'light' ? '#efefeb' : '#111111');
  }, []);
  useEffect(() => {
    let t: ThemeChoice = 'system';
    try {
      t = (localStorage.getItem(THEME_KEY) as ThemeChoice) || 'system';
    } catch {}
    setThemeState(t);
    applyTheme(t);
    const mq = matchMedia('(prefers-color-scheme: light)');
    const onChange = () => {
      let cur: ThemeChoice = 'system';
      try {
        cur = (localStorage.getItem(THEME_KEY) as ThemeChoice) || 'system';
      } catch {}
      if (cur === 'system') applyTheme('system');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [applyTheme]);
  const setTheme = (t: ThemeChoice) => {
    setThemeState(t);
    try {
      localStorage.setItem(THEME_KEY, t);
    } catch {}
    applyTheme(t);
  };

  // ---- Données -----------------------------------------------------------
  const loadAll = useCallback(async () => {
    const [t, c, s] = await Promise.all([
      api<{ tasks: Task[] }>('/api/tasks?all=1'),
      api<{ clients: Client[] }>('/api/clients'),
      api<{ settings: Settings }>('/api/settings'),
    ]);
    setTasks(t.tasks);
    setClients(c.clients);
    setSettings(s.settings);
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && tz !== s.settings.timezone) {
      api<{ settings: Settings }>('/api/settings', { method: 'PATCH', body: { timezone: tz } }).then((r) => setSettings(r.settings)).catch(() => {});
    }
  }, []);

  const refreshTasks = useCallback(async () => {
    const t = await api<{ tasks: Task[] }>('/api/tasks?all=1');
    setTasks(t.tasks);
  }, []);

  const boot = useCallback(async () => {
    setPhase('boot');
    const started = Date.now();
    try {
      const s = await api<{ configured: boolean; unlocked: boolean; lockOnOpen: boolean }>('/api/session');
      // Code demandé à chaque ouverture : on ne charge rien avant qu'il soit saisi.
      const open = s.unlocked && !s.lockOnOpen;
      if (open) await loadAll();
      await new Promise((r) => setTimeout(r, Math.max(0, 900 - (Date.now() - started))));
      setPhase(!s.configured ? 'setup' : open ? 'ready' : 'locked');
    } catch (e) {
      setBootError((e as Error).message || 'Impossible de joindre le serveur.');
      setPhase('error');
    }
  }, [loadAll]);

  useEffect(() => {
    boot();
  }, [boot]);

  // ---- Notifications push -----------------------------------------------
  const refreshPushState = useCallback(async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      setPush(isIOS() && !isStandalone() ? 'needs-install' : 'unsupported');
      return;
    }
    if (Notification.permission === 'denied') return setPush('denied');
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    setPush(sub && Notification.permission === 'granted' ? 'on' : 'off');
    // Réenregistre l'abonnement à chaque ouverture (il peut changer).
    if (sub) api('/api/push/subscribe', { body: sub.toJSON() }).catch(() => {});
  }, []);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).then(() => refreshPushState()).catch(() => {});
    } else refreshPushState();
  }, [refreshPushState]);

  const enablePush = async () => {
    try {
      if (isIOS() && !isStandalone()) {
        setView('install');
        return;
      }
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        setPush(perm === 'denied' ? 'denied' : 'off');
        return toast('Notifications refusées');
      }
      const reg = await navigator.serviceWorker.ready;
      const { publicKey } = await api<{ publicKey: string }>('/api/push/key');
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) }));
      await api('/api/push/subscribe', { body: sub.toJSON() });
      setPush('on');
      toast('Rappels activés sur cet appareil');
    } catch (e) {
      onError(e);
    }
  };

  const testPush = async () => {
    try {
      const r = await api<{ devices: number; delivered: number }>('/api/push/test', { body: {} });
      toast(r.delivered ? `Envoyée à ${r.delivered} appareil${r.delivered > 1 ? 's' : ''}` : 'Aucun appareil abonné');
    } catch (e) {
      onError(e);
    }
  };

  // ---- Rappels : vérification interne tant que l'app est ouverte ---------
  useEffect(() => {
    if (phase !== 'ready') return;
    const tick = () => {
      fetch('/api/rappels', { method: 'POST' }).catch(() => {});
      refreshTasks().catch(onError);
    };
    tick();
    const t = setInterval(tick, 60_000);
    const onVis = () => document.visibilityState === 'visible' && tick();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [phase, refreshTasks, onError]);

  // Verrouillage au retour, après le délai choisi en arrière-plan.
  const hiddenAt = useRef<number | null>(null);
  useEffect(() => {
    if (phase !== 'ready') return;
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt.current = Date.now();
        return;
      }
      const since = hiddenAt.current;
      hiddenAt.current = null;
      if (settings.lockOnOpen && since !== null && Date.now() - since >= Math.max(3, settings.lockAfter) * 1000) {
        setSheet(null);
        setPhase('locked');
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [phase, settings.lockOnOpen, settings.lockAfter]);

  // Ouverture depuis une notification : /?tache=12
  useEffect(() => {
    if (phase !== 'ready') return;
    const id = Number(new URLSearchParams(location.search).get('tache'));
    if (id) {
      setDetailId(id);
      history.replaceState(null, '', '/');
      history.pushState({ d: id }, '');
    }
  }, [phase]);

  // ---- Navigation avec le bouton retour ----------------------------------
  const openDetail = (t: Task) => {
    setDetailId(t.id);
    setDetailTask(t);
    history.pushState({ d: t.id }, '');
  };
  const closeDetail = () => {
    setDetailId(null);
    setDetailTask(null);
  };
  useEffect(() => {
    const onPop = () => {
      if (sheet) setSheet(null);
      else if (detailId) closeDetail();
      else if (view === 'install') setView('settings');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [sheet, detailId, view]);

  // ---- Actions -----------------------------------------------------------
  const upsert = (t: Task) => {
    setTasks((list) => [...list.filter((x) => x.id !== t.id), t]);
    if (detailId === t.id) setDetailTask(t);
  };

  const saveDraft = async (d: Draft, task?: Task) => {
    const body = { ...d, deadline: d.deadline.toISOString() };
    const r = task
      ? await api<{ task: Task }>(`/api/tasks/${task.id}`, { method: 'PATCH', body })
      : await api<{ task: Task }>('/api/tasks', { body });
    upsert(r.task);
    setSheet(null);
    toast(task ? 'Tâche modifiée' : 'Tâche ajoutée. Au taf.');
  };

  const markDone = async (t: Task) => {
    try {
      navigator.vibrate?.([30, 40, 60]);
      const r = await api<{ task: Task }>(`/api/tasks/${t.id}`, { method: 'PATCH', body: { action: 'done' } });
      upsert(r.task);
      toast(sorted.length > 1 ? 'Bien joué. Suivante.' : 'Tout est fait. Respire.');
    } catch (e) {
      onError(e);
    }
  };
  const reopen = async (t: Task) => {
    try {
      const r = await api<{ task: Task }>(`/api/tasks/${t.id}`, { method: 'PATCH', body: { action: 'reopen' } });
      upsert(r.task);
    } catch (e) {
      onError(e);
    }
  };
  const postpone = async (t: Task, to: Date) => {
    try {
      const r = await api<{ task: Task }>(`/api/tasks/${t.id}`, { method: 'PATCH', body: { action: 'postpone', deadline: to.toISOString() } });
      upsert(r.task);
      setSheet(null);
      toast('Reportée. Ne prends pas l’habitude.');
    } catch (e) {
      onError(e);
    }
  };
  const remove = async (t: Task) => {
    if (!confirm(`Supprimer « ${t.title} » ?`)) return;
    try {
      await api(`/api/tasks/${t.id}`, { method: 'DELETE' });
      setTasks((l) => l.filter((x) => x.id !== t.id));
      closeDetail();
      toast('Tâche supprimée');
    } catch (e) {
      onError(e);
    }
  };

  const createClient = async (name: string) => {
    try {
      const r = await api<{ client: Client }>('/api/clients', { body: { name } });
      setClients((l) => [...l, r.client].sort((a, b) => a.name.localeCompare(b.name, 'fr')));
      return r.client;
    } catch (e) {
      onError(e);
      return null;
    }
  };
  const renameClient = async (c: Client, name: string) => {
    try {
      await api(`/api/clients/${c.id}`, { method: 'PATCH', body: { name } });
      setClients((l) => l.map((x) => (x.id === c.id ? { ...x, name } : x)));
      setTasks((l) => l.map((t) => (t.clientId === c.id ? { ...t, clientName: name } : t)));
    } catch (e) {
      onError(e);
    }
  };
  const deleteClient = async (c: Client) => {
    try {
      await api(`/api/clients/${c.id}`, { method: 'DELETE' });
      setClients((l) => l.filter((x) => x.id !== c.id));
      setTasks((l) => l.map((t) => (t.clientId === c.id ? { ...t, clientId: null, clientName: null } : t)));
    } catch (e) {
      onError(e);
    }
  };

  const changeSettings = async (patch: Partial<Settings>) => {
    setSettings((s) => ({ ...s, ...patch }));
    try {
      const r = await api<{ settings: Settings }>('/api/settings', { method: 'PATCH', body: patch });
      setSettings(r.settings);
    } catch (e) {
      onError(e);
    }
  };

  const lock = async () => {
    await api('/api/lock', { body: {} }).catch(() => {});
    setPhase('locked');
  };

  const onVoiceText = (text: string) => {
    const p = parseSpoken(text, clients, new Date(), settings.timezone);
    const initial: Partial<Draft> = { title: p.title || text };
    if (p.clientId) initial.clientId = p.clientId;
    if (p.deadline) initial.deadline = p.deadline;
    if (p.importance) initial.importance = p.importance;
    if (p.priority) initial.priority = p.priority;
    setSheet({ kind: 'add', initial, transcript: text });
  };

  const sorted = useMemo(() => sortTasks(tasks.filter((t) => !t.doneAt)), [tasks]);
  const done = useMemo(() => tasks.filter((t) => t.doneAt).sort((a, b) => new Date(b.doneAt!).getTime() - new Date(a.doneAt!).getTime()), [tasks]);
  const detail = detailId ? (tasks.find((t) => t.id === detailId) ?? (detailTask?.id === detailId ? detailTask : null)) : null;

  useEffect(() => {
    if (detailId && !detail && phase === 'ready') {
      api<{ tasks: Task[] }>('/api/tasks?all=1')
        .then((r) => {
          const t = r.tasks.find((x) => x.id === detailId);
          if (t) setDetailTask(t);
          else setDetailId(null);
        })
        .catch(onError);
    }
  }, [detailId, detail, phase, onError]);

  // ---- Rendu ---------------------------------------------------------------
  if (phase === 'boot') return <Splash />;
  if (phase === 'error') return <Splash error={bootError} onRetry={boot} />;
  if (phase === 'setup' || phase === 'locked')
    return (
      <main className="app">
        <PinScreen setup={phase === 'setup'} onDone={() => loadAll().then(() => setPhase('ready')).catch(onError)} />
      </main>
    );

  const showTabs = !detail && view !== 'install';

  return (
    <main className="app">
      {detail ? (
        <Detail
          task={detail}
          now={now}
          settings={settings}
          onBack={() => history.back()}
          onEdit={() => setSheet({ kind: 'edit', task: detail })}
          onDelete={() => remove(detail)}
          onDone={() => markDone(detail).then(() => history.back())}
          onReopen={() => reopen(detail)}
          onPostpone={() => setSheet({ kind: 'postpone', task: detail })}
        />
      ) : view === 'home' ? (
        <Home
          tasks={sorted}
          done={done}
          now={now}
          tz={settings.timezone}
          maxPostpones={settings.maxPostpones}
          onOpen={openDetail}
          onDone={markDone}
          onPostpone={(t) => setSheet({ kind: 'postpone', task: t })}
          onVoice={() => setSheet({ kind: 'voice' })}
          onAdd={() => setSheet({ kind: 'add' })}
        />
      ) : view === 'clients' ? (
        <Clients clients={clients} tasks={sorted} now={now} settings={settings} onOpenTask={openDetail} onCreate={createClient} onRename={renameClient} onDelete={deleteClient} />
      ) : view === 'stats' ? (
        <Stats tasks={tasks} now={now} tz={settings.timezone} />
      ) : view === 'settings' ? (
        <SettingsScreen
          settings={settings}
          theme={theme}
          push={push}
          onTheme={setTheme}
          onChange={changeSettings}
          onEnablePush={enablePush}
          onTestPush={testPush}
          onInstall={() => { setView('install'); history.pushState({ v: 'install' }, ''); }}
          onLock={lock}
          toast={toast}
        />
      ) : (
        <Install installed={!(isIOS() && !isStandalone())} onEnable={() => enablePush().then(() => setView('settings'))} onBack={() => setView('settings')} />
      )}

      {showTabs && (
        <>
          <div className="fade-bottom" />
          <nav className="tabbar" aria-label="Navigation">
            <div className="pill">
              <span className="pill-indicator" style={{ transform: `translateX(${['home', 'clients', 'stats', 'settings'].indexOf(view) * 70.67}px)` }} aria-hidden="true" />
              {([['home', 'home', 'Accueil'], ['clients', 'users', 'Clients'], ['stats', 'chart', 'Stats'], ['settings', 'adjustments', 'Réglages']] as const).map(([v, icon, label]) => (
                <button key={v} aria-label={label} aria-current={view === v ? 'page' : undefined} onClick={() => { setView(v); window.scrollTo({ top: 0 }); }}>
                  <Icon name={icon} size={22} />
                </button>
              ))}
            </div>
            <button className="plus" aria-label="Nouvelle tâche" onClick={() => setSheet({ kind: 'add' })}>
              <Icon name="plus" size={26} stroke={2.2} />
            </button>
          </nav>
        </>
      )}

      {(sheet?.kind === 'add' || sheet?.kind === 'edit') && (
        <AddFlow
          key={sheet.kind === 'edit' ? `edit-${sheet.task.id}` : (sheet.transcript ?? 'new')}
          task={sheet.kind === 'edit' ? sheet.task : undefined}
          initial={sheet.kind === 'add' ? sheet.initial : undefined}
          transcript={sheet.kind === 'add' ? sheet.transcript : undefined}
          clients={clients}
          settings={settings}
          onClose={() => setSheet(null)}
          onSave={(d) => saveDraft(d, sheet.kind === 'edit' ? sheet.task : undefined)}
          onCreateClient={createClient}
          onVoice={() => setSheet({ kind: 'voice' })}
        />
      )}
      {sheet?.kind === 'postpone' && (
        <PostponeSheet task={sheet.task} settings={settings} now={now} onClose={() => setSheet(null)} onPick={(d) => postpone(sheet.task, d)} />
      )}
      {sheet?.kind === 'voice' && <VoiceSheet onClose={() => setSheet(null)} onResult={onVoiceText} />}

      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
    </main>
  );
}
