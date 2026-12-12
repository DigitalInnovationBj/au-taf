export type Intensity = 'doux' | 'intensif' | 'sans-pitie';

export type Client = { id: number; name: string };

export type Task = {
  id: number;
  title: string;
  clientId: number | null;
  clientName: string | null;
  importance: number;
  priority: number;
  deadline: string;
  firstDeadline: string;
  intensity: Intensity;
  notes: string;
  postpones: number;
  doneAt: string | null;
  createdAt: string;
  /** « claude » quand la tâche a été ajoutée depuis une discussion avec Claude. */
  source: 'app' | 'claude';
  /** Tâche à terminer avant de pouvoir attaquer celle-ci. */
  blockedBy: number | null;
};

export type Settings = {
  timezone: string;
  intensity: Intensity;
  prealerts: boolean;
  dayof: boolean;
  late: boolean;
  silence: boolean;
  silenceFrom: number;
  silenceTo: number;
  recap: boolean;
  recapHour: number;
  maxPostpones: number;
  lockOnOpen: boolean;
  lockAfter: number;
};

export const DEFAULT_SETTINGS: Settings = {
  timezone: 'Africa/Porto-Novo',
  intensity: 'intensif',
  prealerts: true,
  dayof: true,
  late: true,
  silence: true,
  silenceFrom: 23,
  silenceTo: 7,
  recap: true,
  recapHour: 8,
  maxPostpones: 3,
  lockOnOpen: true,
  lockAfter: 0,
};

export const IMPORTANCE = ['Faible', 'Moyenne', 'Haute', 'Critique'];
export const PRIORITY = ['Plus tard', 'Bientôt', 'Vite', 'Urgent'];
export const INTENSITIES: { id: Intensity; label: string }[] = [
  { id: 'doux', label: 'Doux' },
  { id: 'intensif', label: 'Intensif' },
  { id: 'sans-pitie', label: 'Sans pitié' },
];

/** La tâche qui bloque encore celle-ci (présente et pas terminée dans la liste), sinon undefined. */
export function blockerOf(task: Task, tasks: Task[]) {
  if (!task.blockedBy) return undefined;
  const b = tasks.find((t) => t.id === task.blockedBy);
  return b && !b.doneAt ? b : undefined;
}

export function sortTasks(tasks: Task[]) {
  const byRank = [...tasks].sort(
    (a, b) =>
      b.importance - a.importance ||
      b.priority - a.priority ||
      new Date(a.deadline).getTime() - new Date(b.deadline).getTime(),
  );
  // Ce qui est bloqué attend que la tâche d'avant soit finie.
  return [...byRank.filter((t) => !blockerOf(t, tasks)), ...byRank.filter((t) => blockerOf(t, tasks))];
}
