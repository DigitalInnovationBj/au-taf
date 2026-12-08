'use client';
import type { Client, Settings, Task } from './types';

const SNAP = 'autaf-snapshot';
const QUEUE = 'autaf-queue';
const PIN = 'autaf-pin';
const IDS = 'autaf-ids';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

// ---- Dernière version connue des données ---------------------------------
export type Snapshot = { tasks: Task[]; clients: Client[]; settings: Settings; savedAt: number };
export const loadSnapshot = () => read<Snapshot | null>(SNAP, null);
export const saveSnapshot = (s: Omit<Snapshot, 'savedAt'>) => write(SNAP, { ...s, savedAt: Date.now() });

// ---- File d'attente des modifications faites hors ligne ------------------
export type Op = { id: string; method: 'POST' | 'PATCH' | 'DELETE'; path: string; body?: Record<string, unknown>; temp?: number; kind?: 'task' | 'client' };
export const loadQueue = () => read<Op[]>(QUEUE, []);
const saveQueue = (q: Op[]) => write(QUEUE, q);
export function enqueue(op: Omit<Op, 'id'>) {
  const q = loadQueue();
  q.push({ ...op, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}` });
  saveQueue(q);
  return q.length;
}

type IdMap = { task: Record<string, number>; client: Record<string, number> };
const loadIds = () => read<IdMap>(IDS, { task: {}, client: {} });

/** Identifiant temporaire (négatif) pour un élément créé hors ligne. */
export const tempId = () => -Math.floor(Date.now() + Math.random() * 1000);

function resolve(op: Op, ids: IdMap): Op {
  let path = op.path.replace(/\/api\/tasks\/(-\d+)/, (m, t) => (ids.task[t] ? `/api/tasks/${ids.task[t]}` : m));
  path = path.replace(/\/api\/clients\/(-\d+)/, (m, t) => (ids.client[t] ? `/api/clients/${ids.client[t]}` : m));
  const body = op.body ? { ...op.body } : undefined;
  if (body && typeof body.clientId === 'number' && body.clientId < 0 && ids.client[String(body.clientId)]) body.clientId = ids.client[String(body.clientId)];
  return { ...op, path, body };
}

export type FlushResult = { sent: number; left: number; locked: boolean; ids: IdMap; rejected: number };

/**
 * Envoie les modifications en attente, dans l'ordre. S'arrête à la première coupure réseau.
 * Une modification refusée par le serveur (élément supprimé entre-temps…) est abandonnée.
 */
let running: Promise<FlushResult> | null = null;
export function flushQueue(): Promise<FlushResult> {
  if (!running) running = doFlush().finally(() => (running = null));
  return running;
}

async function doFlush(): Promise<FlushResult> {
  const ids = loadIds();
  const drop = (id: string) => saveQueue(loadQueue().filter((x) => x.id !== id));
  let sent = 0;
  let rejected = 0;
  let locked = false;
  // La file est relue à chaque tour : une action ajoutée pendant l'envoi n'est jamais perdue.
  for (let next = loadQueue()[0]; next; next = loadQueue()[0]) {
    const op = resolve(next, ids);
    if (/\/-\d+/.test(op.path) || (typeof op.body?.clientId === 'number' && (op.body.clientId as number) < 0)) {
      // Dépend d'un élément dont la création a échoué : on l'abandonne.
      drop(next.id);
      rejected++;
      continue;
    }
    let res: Response;
    try {
      res = await fetch(op.path, {
        method: op.method,
        headers: op.body ? { 'Content-Type': 'application/json' } : undefined,
        body: op.body ? JSON.stringify(op.body) : undefined,
        cache: 'no-store',
      });
    } catch {
      break;
    }
    if (res.status === 401) {
      locked = true;
      break;
    }
    if (res.ok && op.temp !== undefined && op.kind) {
      const data = await res.json().catch(() => ({}));
      const real = op.kind === 'task' ? data.task?.id : data.client?.id;
      if (typeof real === 'number') ids[op.kind][String(op.temp)] = real;
      write(IDS, ids);
    }
    if (res.ok) sent++;
    else rejected++;
    drop(next.id);
  }
  const left = loadQueue().length;
  if (!left) write(IDS, { task: {}, client: {} });
  return { sent, left, locked, ids, rejected };
}

// ---- Code PIN vérifiable hors ligne --------------------------------------
type PinHash = { salt: string; hash: string };
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (h: string) => Uint8Array.from(h.match(/../g)!.map((x) => parseInt(x, 16)));

async function derive(pin: string, salt: Uint8Array) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: salt as BufferSource, iterations: 210_000, hash: 'SHA-256' }, key, 256);
  return hex(bits);
}

/** Garde une empreinte du code sur l'appareil (jamais le code lui-même). */
export async function rememberPin(pin: string) {
  try {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    write(PIN, { salt: hex(salt), hash: await derive(pin, salt) } satisfies PinHash);
  } catch {}
}

export const hasOfflinePin = () => Boolean(read<PinHash | null>(PIN, null));

export async function checkPinOffline(pin: string) {
  const rec = read<PinHash | null>(PIN, null);
  if (!rec) return false;
  try {
    return (await derive(pin, unhex(rec.salt))) === rec.hash;
  } catch {
    return false;
  }
}

export const isNetworkError = (e: unknown) => (e as { status?: number })?.status === 0;
