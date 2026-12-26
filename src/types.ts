export type GroceryCategory =
  | 'latticini'
  | 'carne'
  | 'verdura'
  | 'forno'
  | 'dispensa'
  | 'bevande'
  | 'casa'
  | 'altro';

export type RecurrenceRule =
  | 'none'
  | 'daily'
  | 'weekdays'
  | 'weekly'
  | 'biweekly'
  | 'monthly'
  | 'yearly'
  | 'custom';

export interface TaskItem {
  id: string;
  title: string;
  dueDate: string | null; // YYYY-MM-DD
  dueTime: string | null; // HH:mm
  urgent: boolean;
  completed: boolean;
  completedAt: string | null;
  recurrence: RecurrenceRule;
  customIntervalDays?: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShoppingItem {
  id: string;
  name: string;
  quantity: string;
  category: GroceryCategory;
  checked: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CustomList {
  id: string;
  name: string;
  kind: 'shopping' | 'tasks';
  pinned: boolean;
  shareCode?: string;
  items: ShoppingItem[];
  tasks: TaskItem[];
  createdAt: string;
  updatedAt: string;
}

export interface SharedListRecord {
  code: string;
  name: string;
  kind: 'shopping' | 'tasks';
  version: number;
  createdAt: string;
  updatedAt: string;
  items: ShoppingItem[];
  tasks: TaskItem[];
}

export interface ParsedTaskResult {
  title: string;
  dueDate: string | null;
  dueTime: string | null;
  detectedLabel: string | null;
  recurrence: RecurrenceRule;
  urgent: boolean;
  suggestedKind: 'task' | 'shopping';
  source: 'ai' | 'local';
}

export interface ParsedGroceryItem {
  name: string;
  quantity: string;
  category: GroceryCategory;
}

export type ActiveView = 'tasks' | 'shopping' | 'share' | 'widgets';

export const CATEGORY_META: Record<
  GroceryCategory,
  {label: string; shortLabel: string; accentClass: string; order: number}
> = {
  verdura: {
    label: 'Frutta e verdura',
    shortLabel: 'Verdura',
    accentClass: 'text-emerald-700 dark:text-emerald-400',
    order: 1,
  },
  latticini: {
    label: 'Latticini e uova',
    shortLabel: 'Latticini',
    accentClass: 'text-sky-700 dark:text-sky-400',
    order: 2,
  },
  carne: {
    label: 'Carne e pesce',
    shortLabel: 'Carne',
    accentClass: 'text-rose-700 dark:text-rose-400',
    order: 3,
  },
  forno: {
    label: 'Pane e forno',
    shortLabel: 'Forno',
    accentClass: 'text-amber-700 dark:text-amber-400',
    order: 4,
  },
  dispensa: {
    label: 'Dispensa',
    shortLabel: 'Dispensa',
    accentClass: 'text-orange-700 dark:text-orange-400',
    order: 5,
  },
  bevande: {
    label: 'Bevande',
    shortLabel: 'Bevande',
    accentClass: 'text-indigo-700 dark:text-indigo-400',
    order: 6,
  },
  casa: {
    label: 'Casa e igiene',
    shortLabel: 'Casa',
    accentClass: 'text-teal-700 dark:text-teal-400',
    order: 7,
  },
  altro: {
    label: 'Altro',
    shortLabel: 'Altro',
    accentClass: 'text-stone-600 dark:text-stone-400',
    order: 8,
  },
};

export const RECURRENCE_LABELS: Record<RecurrenceRule, string> = {
  none: 'Mai',
  daily: 'Ogni giorno',
  weekdays: 'Giorni feriali',
  weekly: 'Ogni settimana',
  biweekly: 'Ogni 2 settimane',
  monthly: 'Ogni mese',
  yearly: 'Ogni anno',
  custom: 'Personalizzata',
};

export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export function formatCodeDisplay(code: string): string {
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length <= 4) return clean;
  return `${clean.slice(0, 4)}-${clean.slice(4, 8)}`;
}

export function normalizeCodeInput(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getNowTimeHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function addDaysISO(dateISO: string, days: number): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function addMonthsISO(dateISO: string, months: number): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(y, m - 1 + months, 1);
  const lastDay = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
  dt.setDate(Math.min(d, lastDay));
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function getNextRecurrenceDate(
  currentDate: string | null,
  rule: RecurrenceRule,
  customIntervalDays?: number,
): string | null {
  if (rule === 'none') return null;
  const base = currentDate || getTodayISO();
  const [y, m, d] = base.split('-').map(Number);
  const dt = new Date(y, m - 1, d);

  switch (rule) {
    case 'daily':
      return addDaysISO(base, 1);
    case 'weekdays': {
      let add = 1;
      const dow = dt.getDay(); // 0 sun, 5 fri, 6 sat
      if (dow === 5) add = 3;
      else if (dow === 6) add = 2;
      return addDaysISO(base, add);
    }
    case 'weekly':
      return addDaysISO(base, 7);
    case 'biweekly':
      return addDaysISO(base, 14);
    case 'monthly':
      return addMonthsISO(base, 1);
    case 'yearly':
      return addMonthsISO(base, 12);
    case 'custom':
      return addDaysISO(base, Math.max(1, customIntervalDays || 3));
    default:
      return null;
  }
}

export function isTaskOverdue(task: TaskItem, now = new Date()): boolean {
  if (task.completed || !task.dueDate) return false;
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (task.dueDate < today) return true;
  if (task.dueDate === today && task.dueTime) {
    const nowTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    return task.dueTime < nowTime;
  }
  return false;
}

export function isTaskToday(task: TaskItem, today = getTodayISO()): boolean {
  if (task.completed) return false;
  return task.dueDate === today || (!task.dueDate && task.urgent);
}

export function isTaskScheduled(task: TaskItem, today = getTodayISO()): boolean {
  if (task.completed) return false;
  return Boolean(task.dueDate && task.dueDate > today) || (!task.dueDate && !task.urgent);
}

const IT_MONTHS = [
  'gen', 'feb', 'mar', 'apr', 'mag', 'giu',
  'lug', 'ago', 'set', 'ott', 'nov', 'dic',
];

export function formatItalianDateTime(dueDate: string | null, dueTime: string | null): string {
  if (!dueDate && !dueTime) return '';
  const today = getTodayISO();
  const tomorrow = addDaysISO(today, 1);
  const yesterday = addDaysISO(today, -1);

  let dateLabel = '';
  if (dueDate) {
    if (dueDate === today) dateLabel = 'Oggi';
    else if (dueDate === tomorrow) dateLabel = 'Domani';
    else if (dueDate === yesterday) dateLabel = 'Ieri';
    else {
      const [y, m, d] = dueDate.split('-').map(Number);
      const currentYear = new Date().getFullYear();
      dateLabel = `${d} ${IT_MONTHS[(m - 1) % 12]}${y !== currentYear ? ` ${y}` : ''}`;
    }
  }

  if (dateLabel && dueTime) return `${dateLabel} · ${dueTime}`;
  if (dueTime) return `Oggi · ${dueTime}`;
  return dateLabel;
}
