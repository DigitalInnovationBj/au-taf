import type { Client } from './types';
import { addLocalDays, partsIn, zoned } from './time';

export type Parsed = {
  title: string;
  clientId: number | null;
  clientName: string | null;
  deadline: Date | null;
  importance: number | null;
  priority: number | null;
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, "'");

const NUM: Record<string, number> = {
  un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10,
  onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16, vingt: 20, trente: 30,
  'dix-sept': 17, 'dix-huit': 18, 'dix-neuf': 19, 'vingt et un': 21, 'vingt-deux': 22, 'vingt-trois': 23, 'quarante-cinq': 45,
};
const NUM_RE = Object.keys(NUM).sort((a, b) => b.length - a.length).join('|');
const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTHS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];

/**
 * Lit une phrase dictée en français et en extrait la tâche.
 * Ex. : « Livrer la home de Lux Bois demain à 16h, c'est urgent et critique »
 */
export function parseSpoken(input: string, clients: Client[], now: Date, tz: string): Parsed {
  // Le texte normalisé garde la même longueur que l'original : les positions se correspondent.
  let text = norm(input);
  text = text.replace(new RegExp(`\\b(${NUM_RE})\\b`, 'g'), (w) => String(NUM[w]).padEnd(w.length, ' '));
  const cut: [number, number][] = [];
  const take = (re: RegExp) => {
    const m = re.exec(text);
    if (m) cut.push([m.index, m.index + m[0].length]);
    return m;
  };

  // Client : le nom le plus long reconnu dans la phrase.
  let client: Client | null = null;
  for (const c of [...clients].sort((a, b) => b.name.length - a.name.length)) {
    const n = norm(c.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = take(new RegExp(`(?:\\b(?:pour|de|du|chez|avec|client|a|au)\\s+(?:l'|la\\s+|le\\s+)?)?\\b${n}\\b`));
    if (m) {
      client = c;
      break;
    }
  }

  // Importance et priorité.
  let importance: number | null = null;
  let priority: number | null = null;
  if (take(/\b(c'est\s+|tres\s+)?(critique|vital|capital)e?\b/)) importance = 4;
  else if (take(/\b(c'est\s+)?(tres|super|vraiment)\s+important(e)?\b/)) importance = 4;
  else if (take(/\b(c'est\s+)?(pas|peu)\s+important(e)?\b/)) importance = 1;
  else if (take(/\b(c'est\s+)?important(e)?\b/)) importance = 3;
  if (take(/\b(c'est\s+)?(pas\s+(press|urgent)\w*|pas de rush|quand j'ai le temps|un de ces jours)\b/)) priority = 1;
  else if (take(/\b(c'est\s+)?(tres\s+)?(urgent(e)?|urgence|au plus vite|asap|tout de suite|immediatement)\b/)) priority = 4;
  else if (take(/\b(rapidement|vite|presse)\b/)) priority = 3;
  const lv = take(/\b(priorite|importance)\s+([1-4])\b/);
  if (lv) {
    if (lv[1] === 'priorite') priority = +lv[2];
    else importance = +lv[2];
  }

  // Délai relatif (« dans 2 heures ») : lu avant l'heure pour ne pas le confondre avec « 2 h ».
  let day: Date | null = null;
  let relative: Date | null = null;
  const today = partsIn(now, tz);
  let d: RegExpExecArray | null;
  if ((d = take(/\bdans\s+(\d+)\s*(minutes?|min|heures?|h|jours?|semaines?)\b/))) {
    const n = +d[1];
    const unit = d[2];
    if (/^min/.test(unit)) relative = new Date(now.getTime() + n * 60_000);
    else if (/^h/.test(unit)) relative = new Date(now.getTime() + n * 3_600_000);
    else day = addLocalDays(now, /^sem/.test(unit) ? n * 7 : n, tz);
  }

  // Heure.
  let hour: number | null = null;
  let minute = 0;
  const t1 = take(/\b(?:a|vers|avant|pour)?\s*(\d{1,2})\s*(?:h|heures?|:)\s*(\d{2})?(?:\s*(du matin|de l'apres-midi|de l'apres midi|du soir))?\b/);
  if (t1) {
    hour = +t1[1];
    minute = t1[2] ? +t1[2] : 0;
    if (t1[3] && /apres|soir/.test(t1[3]) && hour < 12) hour += 12;
  } else if (take(/\b(?:a|vers|avant)?\s*midi\b/)) hour = 12;
  else if (take(/\b(?:a|vers|avant)?\s*minuit\b/)) {
    hour = 23;
    minute = 59;
  } else if (take(/\bce soir\b/)) hour = 19;
  else if (take(/\bce matin\b/)) hour = 10;

  // Date.
  if (day || relative) {
    // déjà fixée par « dans N jours »
  } else if (take(/\bapres[- ]demain\b/)) day = addLocalDays(now, 2, tz);
  else if (take(/\bdemain\b/)) day = addLocalDays(now, 1, tz);
  else if (take(/\b(aujourd'hui|ce soir|ce matin|cet apres-midi)\b/)) day = now;
  else if (take(/\b(la\s+)?semaine prochaine\b/)) day = addLocalDays(now, ((8 - today.wd) % 7) || 7, tz, 9, 0);
  else if (take(/\b(?:avant\s+la\s+)?fin de (la\s+)?semaine\b/)) day = addLocalDays(now, (5 - today.wd + 7) % 7, tz);
  else if ((d = take(new RegExp(`\\b(?:le\\s+)?(\\d{1,2})(?:er)?\\s+(${MONTHS.join('|')})\\b`)))) {
    const mo = MONTHS.indexOf(d[2]) + 1;
    let y = today.y;
    if (mo < today.m || (mo === today.m && +d[1] < today.d)) y++;
    day = zoned(y, mo, +d[1], 12, 0, tz);
  } else if ((d = take(new RegExp(`\\b(?:(?:ce|le)\\s+)?(${DAYS.join('|')})(\\s+prochain)?\\b`)))) {
    const wd = DAYS.indexOf(d[1]);
    let diff = (wd - today.wd + 7) % 7;
    if (diff === 0 || d[2]) diff = diff === 0 ? 7 : diff;
    day = addLocalDays(now, diff, tz);
  } else if ((d = take(/\ble\s+(\d{1,2})(?:er)?\b/))) {
    const n = +d[1];
    let mo = today.m;
    let y = today.y;
    if (n < today.d) mo++;
    if (mo > 12) {
      mo = 1;
      y++;
    }
    day = zoned(y, mo, n, 12, 0, tz);
  }

  let deadline: Date | null = relative;
  if (!deadline && (day || hour !== null)) {
    const base = partsIn(day ?? now, tz);
    deadline = zoned(base.y, base.m, base.d, hour ?? 18, hour === null ? 0 : minute, tz);
    if (!day && deadline <= now) deadline = addLocalDays(deadline, 1, tz);
  }

  // Titre : ce qui reste une fois les morceaux reconnus retirés.
  let title = '';
  let last = 0;
  for (const [a, b] of cut.sort((x, y) => x[0] - y[0])) {
    if (a >= last) {
      title += input.slice(last, a) + ' ';
      last = b;
    }
  }
  title += input.slice(last);
  title = title
    .replace(/^\s*(ajoute(r)?|nouvelle tache|tache|rappelle[- ]moi de|rappelle[- ]moi d'|il faut que je|je dois|faut que je)\s*/i, '')
    .replace(/\b(et|c'est|,)\s*(?=[,.]|$)/gi, '')
    .replace(/\s+([,.])/g, '$1')
    .replace(/\s+(à|a|au|pour|de|du|chez|avec|et)\s*$/i, '')
    .replace(/[\s,.;:-]+$/g, '')
    .replace(/^[\s,.;:-]+/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  title = title.charAt(0).toUpperCase() + title.slice(1);

  return { title, clientId: client?.id ?? null, clientName: client?.name ?? null, deadline, importance, priority };
}
