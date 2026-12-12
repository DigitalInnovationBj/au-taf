'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { enqueue, flushQueue, isNetworkError, loadQueue, loadSnapshot, rememberPin, saveSnapshot, tempId, type Op } from '@/lib/offline';
import { GRACE_MS, latestSlot, messageFor } from '@/lib/reminders';
import OfflineBadge from './OfflineBadge';
import { parseSpoken } from '@/lib/parse';
import { blockerOf, DEFAULT_SETTINGS, sortTasks, type Client, type Settings, type Task } from '@/lib/types';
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
      else if (isNetworkError(e)) toast('Pas de connexion');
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

  // ---- Données (avec copie locale pour le hors ligne) ----------------------
  const applyData = useCallback((t: Task[], c: Client[], s: Settings) => {
    setTasks(t);
    setClients(c);
    setSettings(s);
  }, []);

  /** Charge depuis le serveur ; sans connexion, reprend la dernière copie locale. */
  const loadAll = useCallback(async () => {
    try {
      const [t, c, s] = await Promise.all([
        api<{ tasks: Task[] }>('/api/tasks?all=1'),
        api<{ clients: Client[] }>('/api/clients'),
        api<{ settings: Settings }>('/api/settings'),
      ]);
      // Des modifications attendent encore d'être envoyées : on garde l'état local.
      if (loadQueue().length) return;
      applyData(t.tasks, c.clients, s.settings);
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz && tz !== s.settings.timezone) {
        api<{ settings: Settings }>('/api/settings', { method: 'PATCH', body: { timezone: tz } }).then((r) => setSettings(r.settings)).catch(() => {});
      }
    } catch (e) {
      if (!isNetworkError(e)) throw e;
      const snap = loadSnapshot();
      if (!snap) throw new ApiError('Connecte-toi une première fois pour charger tes tâches.', 0);
      applyData(snap.tasks, snap.clients, { ...DEFAULT_SETTINGS, ...snap.settings });
    }
  }, [applyData]);

  const refreshTasks = useCallback(async () => {
    if (loadQueue().length) return;
    try {
      const t = await api<{ tasks: Task[] }>('/api/tasks?all=1');
      if (!loadQueue().length) setTasks(t.tasks);
    } catch (e) {
      if (!isNetworkError(e)) throw e;
    }
  }, []);

  // Copie locale tenue à jour.
  useEffect(() => {
    if (phase === 'ready') saveSnapshot({ tasks, clients, settings });
  }, [phase, tasks, clients, settings]);

  const boot = useCallback(async () => {
    setPhase('boot');
    const started = Date.now();
    const wait = () => new Promise((r) => setTimeout(r, Math.max(0, 900 - (Date.now() - started))));
    try {
      const s = await api<{ configured: boolean; unlocked: boolean; lockOnOpen: boolean }>('/api/session');
      // Code demandé à chaque ouverture : on ne charge rien avant qu'il soit saisi.
      const open = s.unlocked && !s.lockOnOpen;
      if (open) await loadAll();
      await wait();
      setPhase(!s.configured ? 'setup' : open ? 'ready' : 'locked');
    } catch (e) {
      const snap = loadSnapshot();
      if (isNetworkError(e) && snap) {
        await wait();
        if (snap.settings?.lockOnOpen !== false) {
          setPhase('locked');
        } else {
          applyData(snap.tasks, snap.clients, { ...DEFAULT_SETTINGS, ...snap.settings });
          setPhase('ready');
        }
        return;
      }
      setBootError(isNetworkError(e) ? 'Pas de connexion. Connecte-toi une première fois pour charger tes tâches.' : (e as Error).message || 'Impossible de joindre le serveur.');
      setPhase('error');
    }
  }, [loadAll, applyData]);

  useEffect(() => {
    boot();
  }, [boot]);

  // ---- Connexion et synchronisation ----------------------------------------
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const [syncState, setSyncState] = useState<'idle' | 'syncing' | 'synced'>('idle');

  /** Remplace les identifiants temporaires par ceux donnés par le serveur. */
  const applyIds = useCallback((ids: { task: Record<string, number>; client: Record<string, number> }) => {
    const t = (id: number) => ids.task[String(id)] ?? id;
    const c = (id: number | null) => (id !== null && id < 0 ? (ids.client[String(id)] ?? id) : id);
    setTasks((l) => l.map((x) => ({ ...x, id: t(x.id), clientId: c(x.clientId) })));
    setClients((l) => l.map((x) => ({ ...x, id: c(x.id) as number })));
    setDetailId((d) => (d !== null ? t(d) : d));
  }, []);

  const sync = useCallback(async () => {
    if (!loadQueue().length) return;
    setSyncState('syncing');
    const r = await flushQueue();
    applyIds(r.ids);
    setPending(r.left);
    if (r.locked) {
      setSyncState('idle');
      setPhase('locked');
      return;
    }
    if (r.left === 0) {
      setSyncState('synced');
      if (r.rejected) toast(`${r.rejected} modification${r.rejected > 1 ? 's' : ''} n’a pas pu être appliquée`);
      await loadAll().catch(() => {});
      setTimeout(() => setSyncState('idle'), 2200);
    } else setSyncState('idle');
  }, [applyIds, loadAll, toast]);

  useEffect(() => {
    setOnline(navigator.onLine);
    setPending(loadQueue().length);
    const up = () => {
      setOnline(true);
      sync();
    };
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, [sync]);

  /**
   * Envoie une modification. Hors ligne (ou s'il en reste en attente), elle part dans la file
   * et sera envoyée au retour du réseau. L'écran est déjà à jour dans tous les cas.
   * Renvoie false si le serveur l'a refusée.
   */
  const mutate = useCallback(
    async <T,>(op: Omit<Op, 'id'>, after?: (data: T) => void): Promise<boolean> => {
      const queueIt = () => {
        setPending(enqueue(op));
        setOnline(navigator.onLine);
      };
      if (loadQueue().length || !navigator.onLine) {
        queueIt();
        if (navigator.onLine) sync();
        return true;
      }
      try {
        const data = await api<T>(op.path, { method: op.method, body: op.body });
        after?.(data);
        return true;
      } catch (e) {
        if (isNetworkError(e)) {
          queueIt();
          return true;
        }
        onError(e);
        loadAll().catch(() => {});
        return false;
      }
    },
    [sync, onError, loadAll],
  );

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
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .then(() => {
          refreshPushState();
          // Garde la dernière version de l'app pour le hors ligne.
          if (navigator.onLine) navigator.serviceWorker.ready.then((r) => r.active?.postMessage('refresh-shell'));
        })
        .catch(() => {});
    } else refreshPushState();
  }, [refreshPushState]);

  const enablePush = async () => {
    if (!navigator.onLine) return toast('Connexion requise pour activer les rappels');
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
    if (!navigator.onLine) return toast('Connexion requise pour tester');
    try {
      const r = await api<{ devices: number; delivered: number }>('/api/push/test', { body: {} });
      toast(r.delivered ? `Envoyée à ${r.delivered} appareil${r.delivered > 1 ? 's' : ''}` : 'Aucun appareil abonné');
    } catch (e) {
      onError(e);
    }
  };

  // Hors ligne, l'app ouverte relance elle-même à l'écran.
  const localReminders = useCallback(() => {
    const now = new Date();
    let seen: string[] = [];
    try {
      seen = JSON.parse(localStorage.getItem('autaf-local-sent') || '[]');
    } catch {}
    for (const t of tasks) {
      if (t.doneAt) continue;
      const slot = latestSlot(t, settings, now);
      if (!slot || now.getTime() - slot.at.getTime() > GRACE_MS) continue;
      const key = `${t.id}:${slot.key}`;
      if (seen.includes(key)) continue;
      seen.push(key);
      const m = messageFor(t, slot, settings, now);
      toast(`${m.title} · ${m.body}`);
      navigator.vibrate?.(slot.level === 2 ? [200, 100, 200, 100, 400] : [120, 60, 120]);
      break;
    }
    try {
      localStorage.setItem('autaf-local-sent', JSON.stringify(seen.slice(-200)));
    } catch {}
  }, [tasks, settings, toast]);
  const localRef = useRef(localReminders);
  localRef.current = localReminders;

  // ---- Rappels : vérification interne tant que l'app est ouverte ---------
  useEffect(() => {
    if (phase !== 'ready') return;
    const tick = async () => {
      if (navigator.onLine) {
        fetch('/api/rappels', { method: 'POST' }).catch(() => {});
        await sync();
        refreshTasks().catch(onError);
      } else localRef.current();
    };
    tick();
    const t = setInterval(tick, 60_000);
    const onVis = () => document.visibilityState === 'visible' && tick();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [phase, refreshTasks, onError, sync]);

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

  // ---- Actions (appliquées tout de suite à l'écran) ------------------------
  const upsert = (t: Task) => {
    setTasks((list) => [...list.filter((x) => x.id !== t.id), t]);
    if (detailId === t.id) setDetailTask(t);
  };
  const clientNameOf = (id: number | null) => (id === null ? null : (clients.find((c) => c.id === id)?.name ?? null));

  const saveDraft = async (d: Draft, task?: Task) => {
    const body = { ...d, deadline: d.deadline.toISOString() };
    if (task) {
      upsert({ ...task, ...d, deadline: body.deadline, firstDeadline: task.postpones === 0 ? body.deadline : task.firstDeadline, clientName: clientNameOf(d.clientId) });
      await mutate<{ task: Task }>({ method: 'PATCH', path: `/api/tasks/${task.id}`, body }, (r) => upsert(r.task));
    } else {
      const temp = tempId();
      const local: Task = { id: temp, ...d, deadline: body.deadline, firstDeadline: body.deadline, clientName: clientNameOf(d.clientId), postpones: 0, doneAt: null, createdAt: new Date().toISOString(), source: 'app', blockedBy: null };
      upsert(local);
      await mutate<{ task: Task }>({ method: 'POST', path: '/api/tasks', body, temp, kind: 'task' }, (r) => {
        setTasks((l) => [...l.filter((x) => x.id !== temp), r.task]);
      });
    }
    setSheet(null);
    toast(task ? 'Tâche modifiée' : 'Tâche ajoutée. Au taf.');
  };

  const markDone = async (t: Task) => {
    navigator.vibrate?.([30, 40, 60]);
    upsert({ ...t, doneAt: new Date().toISOString() });
    toast(sorted.length > 1 ? 'Bien joué. Suivante.' : 'Tout est fait. Respire.');
    await mutate<{ task: Task }>({ method: 'PATCH', path: `/api/tasks/${t.id}`, body: { action: 'done' } }, (r) => upsert(r.task));
  };
  const reopen = async (t: Task) => {
    upsert({ ...t, doneAt: null });
    await mutate<{ task: Task }>({ method: 'PATCH', path: `/api/tasks/${t.id}`, body: { action: 'reopen' } }, (r) => upsert(r.task));
  };
  const postpone = async (t: Task, to: Date) => {
    if (t.postpones >= settings.maxPostpones) return toast('Plus aucun report possible');
    upsert({ ...t, deadline: to.toISOString(), postpones: t.postpones + 1 });
    setSheet(null);
    toast('Reportée. Ne prends pas l’habitude.');
    await mutate<{ task: Task }>({ method: 'PATCH', path: `/api/tasks/${t.id}`, body: { action: 'postpone', deadline: to.toISOString() } }, (r) => upsert(r.task));
  };
  const remove = async (t: Task) => {
    if (!confirm(`Supprimer « ${t.title} » ?`)) return;
    setTasks((l) => l.filter((x) => x.id !== t.id));
    closeDetail();
    toast('Tâche supprimée');
    await mutate({ method: 'DELETE', path: `/api/tasks/${t.id}` });
  };

  const sortClients = (l: Client[]) => [...l].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const createClient = async (name: string) => {
    if (clients.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      toast('Ce client existe déjà');
      return null;
    }
    const temp = tempId();
    let result: Client = { id: temp, name };
    setClients((l) => sortClients([...l, result]));
    const ok = await mutate<{ client: Client }>({ method: 'POST', path: '/api/clients', body: { name }, temp, kind: 'client' }, (r) => {
      result = r.client;
      setClients((l) => sortClients([...l.filter((x) => x.id !== temp), r.client]));
    });
    return ok ? result : null;
  };
  const renameClient = async (c: Client, name: string) => {
    setClients((l) => sortClients(l.map((x) => (x.id === c.id ? { ...x, name } : x))));
    setTasks((l) => l.map((t) => (t.clientId === c.id ? { ...t, clientName: name } : t)));
    await mutate({ method: 'PATCH', path: `/api/clients/${c.id}`, body: { name } });
  };
  const deleteClient = async (c: Client) => {
    setClients((l) => l.filter((x) => x.id !== c.id));
    setTasks((l) => l.map((t) => (t.clientId === c.id ? { ...t, clientId: null, clientName: null } : t)));
    await mutate({ method: 'DELETE', path: `/api/clients/${c.id}` });
  };

  const changeSettings = async (patch: Partial<Settings>) => {
    setSettings((s) => ({ ...s, ...patch }));
    await mutate<{ settings: Settings }>({ method: 'PATCH', path: '/api/settings', body: patch }, (r) => setSettings(r.settings));
  };

  // Verrouillage côté appareil : le code est redemandé, la session reste valable.
  const lock = () => {
    setSheet(null);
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
        .catch(() => setDetailId(null));
    }
  }, [detailId, detail, phase]);

  // ---- Rendu ---------------------------------------------------------------
  if (phase === 'boot') return <Splash />;
  if (phase === 'error') return <Splash error={bootError} onRetry={boot} />;
  if (phase === 'setup' || phase === 'locked')
    return (
      <main className="app">
        <PinScreen
          setup={phase === 'setup'}
          onDone={(pin) => {
            rememberPin(pin);
            loadAll().then(() => setPhase('ready')).then(() => sync()).catch(onError);
          }}
        />
      </main>
    );

  const showTabs = !detail && view !== 'install';

  return (
    <main className="app">
      {detail ? (
        <Detail
          task={detail}
          blocker={blockerOf(detail, tasks)}
          unlocks={tasks.filter((t) => t.blockedBy === detail.id && !t.doneAt)}
          onOpenTask={openDetail}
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

      <OfflineBadge online={online} pending={pending} state={syncState} />
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
    </main>
  );
}
