import {
  addDaysISO,
  createId,
  getTodayISO,
  type CustomList,
  type TaskItem,
} from '../types';

const STORAGE_KEYS = {
  tasks: 'pronto_tasks_v1',
  lists: 'pronto_lists_v1',
  theme: 'pronto_theme',
  activeListId: 'pronto_active_list_v1',
};

function seedInitialTasks(): TaskItem[] {
  const today = getTodayISO();
  const yesterday = addDaysISO(today, -1);
  const tomorrow = addDaysISO(today, 1);
  const nextWeek = addDaysISO(today, 4);
  const now = new Date().toISOString();

  return [
    {
      id: createId(),
      title: 'Confermare appuntamento dentista',
      dueDate: yesterday,
      dueTime: '17:00',
      urgent: true,
      completed: false,
      completedAt: null,
      recurrence: 'none',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: createId(),
      title: 'Pagare bolletta luce',
      dueDate: today,
      dueTime: '18:30',
      urgent: true,
      completed: false,
      completedAt: null,
      recurrence: 'monthly',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: createId(),
      title: 'Ritirare pacco in portineria',
      dueDate: today,
      dueTime: '13:00',
      urgent: false,
      completed: false,
      completedAt: null,
      recurrence: 'none',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: createId(),
      title: 'Annaffiare piante sul balcone',
      dueDate: tomorrow,
      dueTime: '09:00',
      urgent: false,
      completed: false,
      completedAt: null,
      recurrence: 'weekly',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: createId(),
      title: 'Revisione auto e controllo gomme',
      dueDate: nextWeek,
      dueTime: '10:30',
      urgent: false,
      completed: false,
      completedAt: null,
      recurrence: 'yearly',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function seedInitialLists(): CustomList[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'lista-spesa-principale',
      name: 'Lista della spesa',
      kind: 'shopping',
      pinned: true,
      items: [
        {
          id: createId(),
          name: 'Latte fresco intero',
          quantity: '1 L',
          category: 'latticini',
          checked: false,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: createId(),
          name: 'Yogurt greco',
          quantity: '2',
          category: 'latticini',
          checked: false,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: createId(),
          name: 'Petto di pollo',
          quantity: '500 g',
          category: 'carne',
          checked: false,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: createId(),
          name: 'Pomodorini datterini',
          quantity: '1 conf',
          category: 'verdura',
          checked: false,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: createId(),
          name: 'Zucchine',
          quantity: '4',
          category: 'verdura',
          checked: false,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: createId(),
          name: 'Pane integrale',
          quantity: '1',
          category: 'forno',
          checked: true,
          createdAt: now,
          updatedAt: now,
        },
      ],
      tasks: [],
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function loadTasks(): TaskItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.tasks);
    if (!raw) return seedInitialTasks();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : seedInitialTasks();
  } catch {
    return seedInitialTasks();
  }
}

export function saveTasks(tasks: TaskItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.tasks, JSON.stringify(tasks));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLists(): CustomList[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.lists);
    if (!raw) return seedInitialLists();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : seedInitialLists();
  } catch {
    return seedInitialLists();
  }
}

export function saveLists(lists: CustomList[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.lists, JSON.stringify(lists));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadActiveListId(lists: CustomList[]): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.activeListId);
    if (saved && lists.some((l) => l.id === saved)) return saved;
  } catch {
    // ignore
  }
  return lists[0]?.id || 'lista-spesa-principale';
}

export function saveActiveListId(id: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS.activeListId, id);
  } catch {
    // ignore
  }
}

export function loadTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.theme);
    if (saved === 'dark' || saved === 'light') return saved;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // ignore
  }
  return 'light';
}

export function saveTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(STORAGE_KEYS.theme, theme);
  } catch {
    // ignore
  }
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }
}
