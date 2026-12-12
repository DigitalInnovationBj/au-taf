import { randomBytes, timingSafeEqual } from 'node:crypto';
import { db, getSetting, setSetting } from './db';
import { clampLevel, getSettings, listTasks } from './data';
import { pushAll } from './push';
import { partsIn, zoned } from './time';
import { IMPORTANCE, INTENSITIES, PRIORITY, type Intensity, type Settings, type Task } from './types';

// ---------------------------------------------------------------------------
// Clé secrète du connecteur : elle fait partie de l'URL donnée à Claude.
// ---------------------------------------------------------------------------

const newKey = () => randomBytes(24).toString('base64url');

export async function mcpKey() {
  let key = await getSetting<string | null>('mcp_key', null);
  if (!key) {
    key = newKey();
    await setSetting('mcp_key', key);
  }
  return key;
}

export async function rotateMcpKey() {
  const key = newKey();
  await setSetting('mcp_key', key);
  return key;
}

export async function checkMcpKey(given: string) {
  const key = await getSetting<string | null>('mcp_key', null);
  if (!key) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(key);
  return a.length === b.length && timingSafeEqual(a, b);
}

// ---------------------------------------------------------------------------
// Outils proposés à Claude
// ---------------------------------------------------------------------------

export const SERVER_INSTRUCTIONS = `Au taf est la to-do list de travail de Hermann (tâches, clients, deadlines, rappels push sur son iPhone et son PC).
Utilise ces outils de toi-même, sans attendre qu'il le demande :
- Dès qu'il évoque un travail à faire, commencé ou pas terminé (« je dois livrer X à Y vendredi », « il me reste la page contact », « faut que je relance Z »), appelle creer_tache. Une simple idée ou une envie vague n'est pas une tâche.
- Quand il dit qu'un travail est fini, appelle terminer_tache. Quand il change une échéance ou un détail, appelle modifier_tache.
- Commence par lister_taches pour retrouver une tâche existante plutôt que d'en créer une en double.
- Chaque ajout, modification ou tâche cochée lui envoie une notification : pas besoin de lui demander la permission, dis-lui juste en une ligne ce que tu as fait dans Au taf.
- Utilise envoyer_notification pour un message personnalisé (ordre des tâches, relance), pas pour répéter ce que les autres outils notifient déjà.
Les dates sont dans le fuseau de Hermann (Africa/Porto-Novo par défaut).`;

const levelDesc = (names: string[]) => names.map((n, i) => `${i + 1} = ${n}`).join(', ');

export const TOOLS = [
  {
    name: 'lister_taches',
    title: 'Lister les tâches',
    description:
      "Liste les tâches d'Au taf (en cours par défaut), triées par importance, priorité puis deadline. À appeler avant de créer, modifier ou terminer une tâche, pour retrouver son id et éviter les doublons, et pour proposer un plan de journée.",
    inputSchema: {
      type: 'object',
      properties: {
        inclure_terminees: { type: 'boolean', description: 'Inclure aussi les tâches terminées (les 50 dernières).' },
        recherche: { type: 'string', description: 'Filtre sur le titre, le client ou les notes.' },
      },
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'lister_clients',
    title: 'Lister les clients',
    description: 'Liste les clients (donneurs d’ordre) enregistrés dans Au taf.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'creer_tache',
    title: 'Ajouter une tâche',
    description:
      "Ajoute une tâche dans Au taf et envoie une notification « Claude a ajouté… » à Hermann. À utiliser DE TOI-MÊME dès qu'il évoque dans la discussion un travail à faire, commencé ou pas terminé, même en passant. Vérifie les doublons : si une tâche ouverte très proche existe déjà, rien n'est créé et la tâche existante est renvoyée (utilise alors modifier_tache). Si aucune échéance n'est donnée, la deadline par défaut est demain 18:00 : dis-le-lui.",
    inputSchema: {
      type: 'object',
      properties: {
        titre: { type: 'string', description: 'Ce qu’il faut faire, court et concret (« Livrer la maquette de la page d’accueil »).' },
        client: { type: 'string', description: 'Nom du client ou donneur d’ordre. Créé s’il n’existe pas. Omettre si c’est pour Hermann lui-même.' },
        deadline: {
          type: 'string',
          description: 'Échéance en ISO 8601 (« 2026-12-18T17:00 » ou « 2026-12-18 »). Sans fuseau, l’heure est celle de Hermann. Une date seule vaut 18:00.',
        },
        importance: { type: 'integer', minimum: 1, maximum: 4, description: `Importance : ${levelDesc(IMPORTANCE)}. Défaut 2.` },
        priorite: { type: 'integer', minimum: 1, maximum: 4, description: `Priorité : ${levelDesc(PRIORITY)}. Défaut 2.` },
        intensite: { type: 'string', enum: INTENSITIES.map((i) => i.id), description: 'Intensité des rappels. Défaut : réglage de l’app.' },
        notes: { type: 'string', description: 'Contexte utile repris de la discussion.' },
        bloquee_par: { type: 'integer', description: 'Id d’une tâche qu’il faut terminer avant de pouvoir faire celle-ci.' },
        forcer: { type: 'boolean', description: 'Créer même si une tâche proche existe déjà.' },
      },
      required: ['titre'],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  {
    name: 'modifier_tache',
    title: 'Modifier une tâche',
    description:
      "Modifie une tâche existante et notifie Hermann. Repousser la deadline compte comme un report (limité par la règle « reports max » de l'app) ; l'avancer ne compte pas. Pour retirer le client ou le blocage, passe une chaîne vide ou 0.",
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'integer', description: 'Id de la tâche (voir lister_taches).' },
        titre: { type: 'string' },
        client: { type: 'string', description: 'Nouveau client ; chaîne vide pour aucun.' },
        deadline: { type: 'string', description: 'Nouvelle échéance ISO 8601 (heure de Hermann si sans fuseau).' },
        importance: { type: 'integer', minimum: 1, maximum: 4 },
        priorite: { type: 'integer', minimum: 1, maximum: 4 },
        intensite: { type: 'string', enum: INTENSITIES.map((i) => i.id) },
        notes: { type: 'string', description: 'Remplace la note.' },
        bloquee_par: { type: 'integer', description: 'Id de la tâche à finir avant ; 0 pour retirer le blocage.' },
        rouvrir: { type: 'boolean', description: 'Rouvrir une tâche terminée.' },
      },
      required: ['id'],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'terminer_tache',
    title: 'Cocher une tâche',
    description: 'Marque une tâche comme terminée (quand Hermann dit qu’il a fini) et le notifie, en signalant les tâches qu’elle débloque.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'integer', description: 'Id de la tâche (voir lister_taches).' } },
      required: ['id'],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'envoyer_notification',
    title: 'Envoyer une notification',
    description:
      "Envoie une notification push personnalisée sur l'iPhone et le PC de Hermann, par exemple « Finis la maquette Case d'art avant d'attaquer Moly ». Court, direct, dans le ton d'Au taf. Respecte le silence de nuit réglé dans l'app.",
    inputSchema: {
      type: 'object',
      properties: {
        titre: { type: 'string', description: 'Titre court (40 caractères max conseillé).' },
        message: { type: 'string', description: 'Corps du message (une ou deux phrases).' },
        tache_id: { type: 'integer', description: 'Tâche ouverte au toucher de la notification.' },
        urgent: { type: 'boolean', description: 'Reste affichée jusqu’à ce qu’il la touche.' },
      },
      required: ['titre', 'message'],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },
] as const;

// ---------------------------------------------------------------------------
// Aides
// ---------------------------------------------------------------------------

class ToolError extends Error {}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined);
const int = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : undefined);
const INTENSITY_IDS = INTENSITIES.map((i) => i.id) as string[];

/** Date ISO ; sans fuseau, elle est lue dans le fuseau de l'app. Une date seule vaut 18:00. */
export function parseDeadline(input: string, tz: string): Date {
  const v = input.trim();
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?)?$/);
  if (m) {
    const [, y, mo, d, h, mi] = m;
    return zoned(+y, +mo, +d, h ? +h : 18, mi ? +mi : 0, tz);
  }
  const date = new Date(v);
  if (Number.isNaN(date.getTime())) throw new ToolError(`Deadline invalide : « ${input} ». Utilise le format ISO 8601, par exemple 2026-12-18T17:00.`);
  return date;
}

function defaultDeadline(tz: string) {
  const p = partsIn(new Date(Date.now() + 86_400_000), tz);
  return zoned(p.y, p.m, p.d, 18, 0, tz);
}

export function formatLocal(iso: string, tz: string) {
  return new Intl.DateTimeFormat('fr-FR', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const STOP = new Set(['le', 'la', 'les', 'de', 'des', 'du', 'un', 'une', 'et', 'a', 'au', 'aux', 'pour', 'sur', 'en', 'l', 'd']);
const words = (s: string) => new Set(norm(s).split(' ').filter((w) => w && !STOP.has(w)));

/** Deux titres décrivent-ils la même tâche ? */
export function similar(a: string, b: string) {
  const na = norm(a);
  const nb = norm(b);
  if (!na || !nb) return false;
  if (na === nb || na.includes(nb) || nb.includes(na)) return true;
  const wa = words(a);
  const wb = words(b);
  if (!wa.size || !wb.size) return false;
  let inter = 0;
  for (const w of wa) if (wb.has(w)) inter++;
  return inter / (wa.size + wb.size - inter) >= 0.6;
}

/** Retrouve le client (sans tenir compte des majuscules, accents ni ponctuation) ou le crée. */
async function resolveClient(name: string | undefined): Promise<{ id: number | null; name: string | null; created: boolean } | undefined> {
  if (name === undefined) return undefined;
  const clean = name.replace(/\s+/g, ' ').slice(0, 80);
  if (!clean) return { id: null, name: null, created: false };
  const sql = await db();
  const all = (await sql`SELECT id, name FROM clients`) as { id: number; name: string }[];
  const found = all.find((c) => norm(c.name) === norm(clean));
  if (found) return { id: found.id, name: found.name, created: false };
  const rows = (await sql`INSERT INTO clients (name) VALUES (${clean}) ON CONFLICT DO NOTHING RETURNING id, name`) as { id: number; name: string }[];
  if (rows.length) return { id: rows[0].id, name: rows[0].name, created: true };
  const again = (await sql`SELECT id, name FROM clients WHERE lower(name) = lower(${clean})`) as { id: number; name: string }[];
  return again[0] ? { id: again[0].id, name: again[0].name, created: false } : { id: null, name: null, created: false };
}

const clientNote = (c: { name: string | null; created: boolean } | undefined) =>
  !c?.name ? '' : c.created ? ` Nouveau client créé : ${c.name}.` : ` Client existant : ${c.name} (aucun client créé).`;

async function getTask(id: number | undefined) {
  if (!id) throw new ToolError('Il manque l’id de la tâche.');
  const [task] = await listTasks({ id });
  if (!task) throw new ToolError(`Aucune tâche avec l’id ${id}. Appelle lister_taches pour retrouver la bonne.`);
  return task;
}

/** Vérifie qu'un blocage existe et ne crée pas de boucle. */
async function checkBlocker(taskId: number | null, blockerId: number) {
  const blocker = await getTask(blockerId);
  if (taskId !== null) {
    if (blockerId === taskId) throw new ToolError('Une tâche ne peut pas se bloquer elle-même.');
    const sql = await db();
    let cur: number | null = blocker.blockedBy;
    for (let i = 0; cur && i < 50; i++) {
      if (cur === taskId) throw new ToolError('Ce blocage créerait une boucle entre les tâches.');
      const rows = (await sql`SELECT blocked_by FROM tasks WHERE id = ${cur}`) as { blocked_by: number | null }[];
      cur = rows[0]?.blocked_by ?? null;
    }
  }
  return blocker;
}

function view(t: Task, all: Task[], s: Settings) {
  const blocker = t.blockedBy ? all.find((x) => x.id === t.blockedBy) : undefined;
  return {
    id: t.id,
    titre: t.title,
    client: t.clientName,
    importance: `${t.importance} (${IMPORTANCE[t.importance - 1]})`,
    priorite: `${t.priority} (${PRIORITY[t.priority - 1]})`,
    deadline: t.deadline,
    deadline_locale: formatLocal(t.deadline, s.timezone),
    en_retard: !t.doneAt && new Date(t.deadline) < new Date(),
    reports: `${t.postpones}/${s.maxPostpones}`,
    intensite: t.intensity,
    notes: t.notes || undefined,
    bloquee_par: t.blockedBy ? { id: t.blockedBy, titre: blocker?.title, terminee: blocker ? Boolean(blocker.doneAt) : true } : undefined,
    ajoutee_par: t.source === 'claude' ? 'Claude' : 'Hermann',
    terminee_le: t.doneAt ? formatLocal(t.doneAt, s.timezone) : undefined,
  };
}

const short = (t: Task) => `${t.title}${t.clientName ? ` (${t.clientName})` : ''}`;
const tag = (id: number) => `claude-${id}-${Date.now()}`;

// ---------------------------------------------------------------------------
// Exécution
// ---------------------------------------------------------------------------

type Args = Record<string, unknown>;

export async function callTool(name: string, a: Args): Promise<{ text: string; data?: unknown; isError?: boolean }> {
  try {
    const s = await getSettings();
    const sql = await db();

    switch (name) {
      case 'lister_taches': {
        const all = await listTasks();
        let list = all.filter((t) => !t.doneAt);
        if (a.inclure_terminees === true) list = [...list, ...all.filter((t) => t.doneAt).slice(0, 50)];
        const q = str(a.recherche, 100);
        if (q) list = list.filter((t) => norm(`${t.title} ${t.clientName ?? ''} ${t.notes}`).includes(norm(q)));
        list.sort((x, y) => Number(Boolean(x.doneAt)) - Number(Boolean(y.doneAt)) || y.importance - x.importance || y.priority - x.priority || +new Date(x.deadline) - +new Date(y.deadline));
        const data = { maintenant: formatLocal(new Date().toISOString(), s.timezone), fuseau: s.timezone, taches: list.map((t) => view(t, all, s)) };
        return { text: JSON.stringify(data, null, 2), data };
      }

      case 'lister_clients': {
        const clients = await sql`SELECT id, name AS nom FROM clients ORDER BY lower(name)`;
        return { text: JSON.stringify({ clients }, null, 2), data: { clients } };
      }

      case 'creer_tache': {
        const title = str(a.titre, 200);
        if (!title) throw new ToolError('Il manque le titre de la tâche.');
        const clientName = str(a.client, 80)?.replace(/\s+/g, ' ');
        const open = await listTasks({ open: true });
        if (a.forcer !== true) {
          const sameClient = (t: Task) => !clientName || !t.clientName || norm(t.clientName) === norm(clientName);
          const dup = open.find((t) => similar(t.title, title) && sameClient(t));
          if (dup) {
            return {
              text: `Rien créé : une tâche ouverte très proche existe déjà (#${dup.id} « ${short(dup)} », deadline ${formatLocal(dup.deadline, s.timezone)}). Utilise modifier_tache pour la mettre à jour, ou creer_tache avec forcer=true si c'est vraiment une autre tâche.`,
              data: { doublon: view(dup, open, s) },
            };
          }
        }
        const client = await resolveClient(clientName);
        const clientId = client?.id ?? null;
        const given = str(a.deadline, 60);
        const deadline = given ? parseDeadline(given, s.timezone) : defaultDeadline(s.timezone);
        const blockerId = int(a.bloquee_par);
        if (blockerId) await checkBlocker(null, blockerId);
        const intensity: Intensity = INTENSITY_IDS.includes(String(a.intensite)) ? (a.intensite as Intensity) : s.intensity;
        const rows = (await sql`INSERT INTO tasks (title, client_id, importance, priority, deadline, first_deadline, intensity, notes, source, blocked_by)
          VALUES (${title}, ${clientId}, ${clampLevel(a.importance)}, ${clampLevel(a.priorite)}, ${deadline.toISOString()}, ${deadline.toISOString()},
            ${intensity}, ${str(a.notes, 2000) ?? ''}, 'claude', ${blockerId || null})
          RETURNING id`) as { id: number }[];
        const [task] = await listTasks({ id: rows[0].id });
        const when = formatLocal(task.deadline, s.timezone);
        await pushAll({ title: 'Claude a ajouté une tâche', body: `${short(task)} · ${when}`, tag: tag(task.id), url: `/?tache=${task.id}` });
        return {
          text: `Tâche #${task.id} ajoutée : « ${short(task)} », deadline ${when}${given ? '' : ' (par défaut, aucune échéance donnée)'}.${clientNote(client)} Hermann a reçu une notification.`,
          data: { tache: view(task, [...open, task], s) },
        };
      }

      case 'modifier_tache': {
        const id = int(a.id);
        const task = await getTask(id);
        const changes: string[] = [];
        let title = task.title;
        let clientId = task.clientId;
        let importance = task.importance;
        let priority = task.priority;
        let intensity = task.intensity;
        let notes = task.notes;
        let deadline = new Date(task.deadline);
        let postpones = task.postpones;
        let firstDeadline = new Date(task.firstDeadline);
        let blockedBy = task.blockedBy;
        let doneAt = task.doneAt;

        const t = str(a.titre, 200);
        if (t && t !== title) {
          title = t;
          changes.push('titre');
        }
        const c = await resolveClient(str(a.client, 80));
        if (c !== undefined && c.id !== clientId) {
          clientId = c.id;
          changes.push(c.name ? `client ${c.name}${c.created ? ' (nouveau)' : ''}` : 'sans client');
        }
        if (a.importance !== undefined) {
          importance = clampLevel(a.importance, importance);
          changes.push(`importance ${IMPORTANCE[importance - 1]}`);
        }
        if (a.priorite !== undefined) {
          priority = clampLevel(a.priorite, priority);
          changes.push(`priorité ${PRIORITY[priority - 1]}`);
        }
        if (INTENSITY_IDS.includes(String(a.intensite))) {
          intensity = a.intensite as Intensity;
          changes.push('intensité');
        }
        const n = str(a.notes, 2000);
        if (n !== undefined) {
          notes = n;
          changes.push('note');
        }
        const dl = str(a.deadline, 60);
        if (dl) {
          const next = parseDeadline(dl, s.timezone);
          if (next.getTime() > deadline.getTime() && !task.doneAt) {
            if (postpones >= s.maxPostpones) {
              throw new ToolError(`Plus aucun report possible pour « ${task.title} » (${postpones}/${s.maxPostpones}, règle de l'app). Hermann peut changer la limite dans les réglages.`);
            }
            postpones++;
            changes.push(`reportée au ${formatLocal(next.toISOString(), s.timezone)} (report ${postpones}/${s.maxPostpones})`);
          } else {
            if (postpones === 0) firstDeadline = next;
            changes.push(`deadline ${formatLocal(next.toISOString(), s.timezone)}`);
          }
          deadline = next;
        }
        if (a.bloquee_par !== undefined) {
          const b = int(a.bloquee_par) ?? 0;
          if (b) {
            const blocker = await checkBlocker(task.id, b);
            blockedBy = b;
            changes.push(`bloquée par « ${blocker.title} »`);
          } else if (blockedBy) {
            blockedBy = null;
            changes.push('plus bloquée');
          }
        }
        if (a.rouvrir === true && doneAt) {
          doneAt = null;
          changes.push('rouverte');
        }
        if (!changes.length) return { text: `Rien à changer sur la tâche #${task.id}.`, data: { tache: view(task, [task], s) } };

        await sql`UPDATE tasks SET title = ${title}, client_id = ${clientId}, importance = ${importance}, priority = ${priority},
          intensity = ${intensity}, notes = ${notes}, deadline = ${deadline.toISOString()}, postpones = ${postpones},
          first_deadline = ${firstDeadline.toISOString()}, blocked_by = ${blockedBy}, done_at = ${doneAt}
          WHERE id = ${task.id}`;
        const [updated] = await listTasks({ id: task.id });
        await pushAll({ title: 'Claude a modifié une tâche', body: `${short(updated)} : ${changes.join(', ')}`, tag: tag(task.id), url: `/?tache=${task.id}` });
        return { text: `Tâche #${task.id} modifiée (${changes.join(', ')}). Hermann a reçu une notification.`, data: { tache: view(updated, await listTasks(), s) } };
      }

      case 'terminer_tache': {
        const task = await getTask(int(a.id));
        if (task.doneAt) return { text: `La tâche #${task.id} « ${short(task)} » était déjà terminée.` };
        await sql`UPDATE tasks SET done_at = now() WHERE id = ${task.id}`;
        const freed = (await listTasks({ open: true })).filter((t) => t.blockedBy === task.id);
        const extra = freed.length ? ` Débloque : ${freed.map((t) => t.title).join(', ')}.` : '';
        await pushAll({
          title: 'Claude a coché une tâche',
          body: `${short(task)} : terminée.${extra}`,
          tag: tag(task.id),
          url: freed.length ? `/?tache=${freed[0].id}` : '/',
        });
        return { text: `Tâche #${task.id} « ${short(task)} » cochée.${extra} Hermann a reçu une notification.` };
      }

      case 'envoyer_notification': {
        const title = str(a.titre, 80);
        const body = str(a.message, 300);
        if (!title || !body) throw new ToolError('Il faut un titre et un message.');
        if (s.silence) {
          const h = partsIn(new Date(), s.timezone).h;
          const quiet = s.silenceFrom > s.silenceTo ? h >= s.silenceFrom || h < s.silenceTo : h >= s.silenceFrom && h < s.silenceTo;
          if (quiet) {
            return { text: `Pas envoyée : silence de nuit actif (${s.silenceFrom}:00 – ${s.silenceTo}:00). Réessaie après ${s.silenceTo}:00.`, isError: true };
          }
        }
        const id = int(a.tache_id);
        const r = await pushAll({ title, body, tag: tag(id ?? 0), url: id ? `/?tache=${id}` : '/', urgent: a.urgent === true });
        if (!r.devices) return { text: 'Aucun appareil abonné : Hermann doit activer les notifications dans les réglages d’Au taf.', isError: true };
        return { text: `Notification envoyée (${r.delivered}/${r.devices} appareil${r.devices > 1 ? 's' : ''}).` };
      }

      default:
        return { text: `Outil inconnu : ${name}`, isError: true };
    }
  } catch (e) {
    if (e instanceof ToolError) return { text: e.message, isError: true };
    return { text: `Erreur d'Au taf : ${(e as Error).message}`, isError: true };
  }
}
