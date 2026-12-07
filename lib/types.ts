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

export function sortTasks(tasks: Task[]) {
  return [...tasks].sort(
    (a, b) =>
      b.importance - a.importance ||
      b.priority - a.priority ||
      new Date(a.deadline).getTime() - new Date(b.deadline).getTime(),
  );
}
