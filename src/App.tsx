/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  CheckSquare,
  LayoutGrid,
  Moon,
  Pin,
  Plus,
  Share2,
  ShoppingBasket,
  Sun,
} from 'lucide-react';
import {OfflineIndicator, PWAInstallButton} from './components/PWAControls';
import {QuickCaptureModal} from './components/QuickCaptureModal';
import {ShareView} from './components/ShareView';
import {ShoppingView} from './components/ShoppingView';
import {TaskBoard} from './components/TaskBoard';
import {UrgentissimoPanel} from './components/UrgentissimoPanel';
import {WidgetsAndGuideView} from './components/WidgetsAndGuideView';
import {
  createId,
  formatCodeDisplay,
  formatItalianDateTime,
  getNextRecurrenceDate,
  isTaskOverdue,
  normalizeCodeInput,
  type ActiveView,
  type CustomList,
  type ShoppingItem,
  type TaskItem,
} from './types';
import {
  addSharedItems,
  clearSharedChecked,
  createSharedList,
  deleteSharedItem,
  fetchSharedList,
  patchSharedItem,
  subscribeSharedList,
} from './utils/sharedApi';
import {
  loadActiveListId,
  loadLists,
  loadTasks,
  loadTheme,
  saveActiveListId,
  saveLists,
  saveTasks,
  saveTheme,
} from './utils/storage';

export default function App() {
  const [tasks, setTasks] = useState<TaskItem[]>(() => loadTasks());
  const [lists, setLists] = useState<CustomList[]>(() => loadLists());
  const [activeListId, setActiveListId] = useState<string>(() => loadActiveListId(loadLists()));
  const [view, setView] = useState<ActiveView>('tasks');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadTheme());

  const [captureOpen, setCaptureOpen] = useState(false);
  const [captureUrgent, setCaptureUrgent] = useState(false);
  const [captureVoice, setCaptureVoice] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [pendingGroceryDictation, setPendingGroceryDictation] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  }, []);

  // Persist locally on device (no account)
  useEffect(() => {
    saveTasks(tasks);
  }, [tasks]);

  useEffect(() => {
    saveLists(lists);
  }, [lists]);

  useEffect(() => {
    saveActiveListId(activeListId);
  }, [activeListId]);

  useEffect(() => {
    saveTheme(theme);
  }, [theme]);

  // Real-time SSE subscriptions for shared lists
  const shareCodesKey = useMemo(
    () =>
      lists
        .map((l) => l.shareCode)
        .filter((c): c is string => Boolean(c))
        .sort()
        .join(','),
    [lists],
  );

  useEffect(() => {
    if (!shareCodesKey) return;
    const codes = shareCodesKey.split(',').filter(Boolean);
    const unsubscribers = codes.map((code) =>
      subscribeSharedList(code, (remote) => {
        setLists((prev) =>
          prev.map((l) =>
            l.shareCode === remote.code
              ? {
                  ...l,
                  name: remote.name,
                  items: remote.items,
                  tasks: remote.tasks,
                  updatedAt: remote.updatedAt,
                }
              : l,
          ),
        );
      }),
    );
    return () => {
      for (const unsub of unsubscribers) unsub();
    };
  }, [shareCodesKey]);

  const handleJoinByCode = useCallback(
    async (rawCode: string) => {
      const clean = normalizeCodeInput(rawCode);
      const remote = await fetchSharedList(clean);
      setLists((prev) => {
        const existing = prev.find((l) => l.shareCode === remote.code);
        if (existing) {
          return prev.map((l) =>
            l.id === existing.id
              ? {
                  ...l,
                  name: remote.name,
                  items: remote.items,
                  tasks: remote.tasks,
                  updatedAt: remote.updatedAt,
                }
              : l,
          );
        }
        const joined: CustomList = {
          id: `shared-${remote.code}`,
          name: remote.name,
          kind: remote.kind,
          pinned: false,
          shareCode: remote.code,
          items: remote.items,
          tasks: remote.tasks,
          createdAt: remote.createdAt,
          updatedAt: remote.updatedAt,
        };
        return [joined, ...prev];
      });
      setActiveListId((prev) => {
        const found = lists.find((l) => l.shareCode === remote.code);
        return found ? found.id : `shared-${remote.code}`;
      });
      setView('shopping');
      showToast(`Lista "${remote.name}" collegata`);
    },
    [lists, showToast],
  );

  // Handle URL shortcuts (?codice=..., ?vista=..., ?azione=detta)
  const handledUrlRef = useRef(false);
  useEffect(() => {
    if (handledUrlRef.current) return;
    handledUrlRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('codice');
    const vista = params.get('vista');
    const azione = params.get('azione');

    if (code) {
      void handleJoinByCode(code).catch((err) => {
        showToast(err instanceof Error ? err.message : 'Codice non trovato.');
      });
      window.history.replaceState({}, '', window.location.pathname);
    } else if (vista === 'spesa') {
      setView('shopping');
    } else if (vista === 'condividi') {
      setView('share');
    } else if (vista === 'widget') {
      setView('widgets');
    }

    if (azione === 'detta') {
      setEditingTask(null);
      setCaptureUrgent(false);
      setCaptureVoice(true);
      setCaptureOpen(true);
    }
  }, [handleJoinByCode, showToast]);

  // Task handlers
  const handleSaveTask = (task: TaskItem, isNew: boolean) => {
    if (isNew) {
      setTasks((prev) => [task, ...prev]);
      showToast('Attività salvata');
    } else {
      setTasks((prev) => prev.map((t) => (t.id === task.id ? task : t)));
      showToast('Modifiche salvate');
    }
  };

  const handleToggleTaskComplete = (id: string) => {
    const now = new Date().toISOString();
    setTasks((prev) => {
      const target = prev.find((t) => t.id === id);
      if (!target) return prev;
      const markingDone = !target.completed;
      const updated = prev.map((t) =>
        t.id === id
          ? {...t, completed: markingDone, completedAt: markingDone ? now : null, updatedAt: now}
          : t,
      );

      // If completing a recurring task, automatically schedule the next occurrence
      if (markingDone && target.recurrence !== 'none') {
        const nextDate = getNextRecurrenceDate(
          target.dueDate,
          target.recurrence,
          target.customIntervalDays,
        );
        if (nextDate) {
          const nextTask: TaskItem = {
            ...target,
            id: createId(),
            dueDate: nextDate,
            completed: false,
            completedAt: null,
            createdAt: now,
            updatedAt: now,
          };
          showToast(
            `Prossima occorrenza: ${formatItalianDateTime(nextDate, target.dueTime)}`,
          );
          return [nextTask, ...updated];
        }
      }
      return updated;
    });
  };

  const handleToggleTaskUrgent = (id: string) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === id ? {...t, urgent: !t.urgent, updatedAt: new Date().toISOString()} : t,
      ),
    );
  };

  const handleDeleteTask = (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    showToast('Attività eliminata');
  };

  const handleClearCompletedTasks = () => {
    setTasks((prev) => prev.filter((t) => !t.completed));
    showToast('Completate rimosse');
  };

  // List & sharing handlers
  const handleCreateList = (name: string) => {
    const now = new Date().toISOString();
    const list: CustomList = {
      id: createId(),
      name,
      kind: 'shopping',
      pinned: false,
      items: [],
      tasks: [],
      createdAt: now,
      updatedAt: now,
    };
    setLists((prev) => [...prev, list]);
    setActiveListId(list.id);
    showToast(`Lista "${name}" creata`);
  };

  const handleDeleteList = (id: string) => {
    setLists((prev) => {
      const next = prev.filter((l) => l.id !== id);
      if (activeListId === id && next[0]) setActiveListId(next[0].id);
      return next;
    });
  };

  const handleTogglePin = (id: string) => {
    setLists((prev) =>
      prev.map((l) =>
        l.id === id ? {...l, pinned: !l.pinned, updatedAt: new Date().toISOString()} : l,
      ),
    );
  };

  const handleShareList = async (list: CustomList) => {
    if (list.shareCode) {
      setView('share');
      return;
    }
    try {
      const remote = await createSharedList(list);
      setLists((prev) =>
        prev.map((l) => (l.id === list.id ? {...l, shareCode: remote.code, updatedAt: remote.updatedAt} : l)),
      );
      showToast(`Codice generato: ${formatCodeDisplay(remote.code)}`);
      setView('share');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Errore durante la condivisione.');
    }
  };

  const handleUnlinkSharedList = (listId: string) => {
    setLists((prev) => prev.map((l) => (l.id === listId ? {...l, shareCode: undefined} : l)));
    showToast('Lista scollegata dal codice');
  };

  const handleAddItems = async (listId: string, items: ShoppingItem[]) => {
    const target = lists.find((l) => l.id === listId);
    if (!target) return;
    setLists((prev) =>
      prev.map((l) =>
        l.id === listId
          ? {...l, items: [...items, ...l.items], updatedAt: new Date().toISOString()}
          : l,
      ),
    );
    if (target.shareCode) {
      try {
        await addSharedItems(target.shareCode, items);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Sincronizzazione in attesa.');
      }
    }
  };

  const handleToggleItem = async (listId: string, itemId: string) => {
    const target = lists.find((l) => l.id === listId);
    const item = target?.items.find((i) => i.id === itemId);
    if (!target || !item) return;
    const nextChecked = !item.checked;
    setLists((prev) =>
      prev.map((l) =>
        l.id === listId
          ? {
              ...l,
              items: l.items.map((i) =>
                i.id === itemId ? {...i, checked: nextChecked, updatedAt: new Date().toISOString()} : i,
              ),
            }
          : l,
      ),
    );
    if (target.shareCode) {
      try {
        await patchSharedItem(target.shareCode, itemId, {checked: nextChecked});
      } catch {
        showToast('Impossibile sincronizzare la modifica.');
      }
    }
  };

  const handleDeleteItem = async (listId: string, itemId: string) => {
    const target = lists.find((l) => l.id === listId);
    if (!target) return;
    setLists((prev) =>
      prev.map((l) =>
        l.id === listId ? {...l, items: l.items.filter((i) => i.id !== itemId)} : l,
      ),
    );
    if (target.shareCode) {
      try {
        await deleteSharedItem(target.shareCode, itemId);
      } catch {
        showToast('Errore di sincronizzazione.');
      }
    }
  };

  const handleClearChecked = async (listId: string) => {
    const target = lists.find((l) => l.id === listId);
    if (!target) return;
    setLists((prev) =>
      prev.map((l) =>
        l.id === listId ? {...l, items: l.items.filter((i) => !i.checked)} : l,
      ),
    );
    if (target.shareCode) {
      try {
        await clearSharedChecked(target.shareCode);
      } catch {
        showToast('Errore di sincronizzazione.');
      }
    }
  };

  const openNewCapture = (urgent = false, voice = false) => {
    setEditingTask(null);
    setCaptureUrgent(urgent);
    setCaptureVoice(voice);
    setCaptureOpen(true);
  };

  const openEditTask = (task: TaskItem) => {
    setEditingTask(task);
    setCaptureUrgent(task.urgent);
    setCaptureVoice(false);
    setCaptureOpen(true);
  };

  const overdueCount = useMemo(() => tasks.filter((t) => isTaskOverdue(t)).length, [tasks]);
  const pinnedLists = useMemo(() => lists.filter((l) => l.pinned), [lists]);

  const navItems: Array<{id: ActiveView; label: string; icon: React.FC<{className?: string}>}> = [
    {id: 'tasks', label: 'Attività', icon: CheckSquare},
    {id: 'shopping', label: 'Spesa', icon: ShoppingBasket},
    {id: 'share', label: 'Condividi', icon: Share2},
    {id: 'widgets', label: 'Widget', icon: LayoutGrid},
  ];

  return (
    <div className="min-h-screen bg-[#F6F6F4] dark:bg-[#111214] text-[#141413] dark:text-[#F4F4F1] pb-20 lg:pb-10">
      {/* Top Bar — 3 zones on desktop, compact 52px on mobile */}
      <header className="sticky top-0 z-30 bg-[#F6F6F4]/90 dark:bg-[#111214]/90 backdrop-blur-md border-b border-[#E4E4DF] dark:border-[#2A2D33] pt-safe">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 h-[52px] lg:h-[64px] flex items-center justify-between gap-8">
          {/* Zone 1: Single wordmark */}
          <button
            type="button"
            onClick={() => setView('tasks')}
            className="font-display text-xl font-bold tracking-tight text-[#141413] dark:text-[#F4F4F1] whitespace-nowrap shrink-0"
          >
            Pronto
          </button>

          {/* Zone 2: Desktop single-line navigation links */}
          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#5A5A55] dark:text-[#A1A1AA]">
            {navItems.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                    active
                      ? 'border-[#1D4ED8] text-[#141413] dark:text-[#F4F4F1]'
                      : 'border-transparent hover:text-[#141413] dark:hover:text-[#F4F4F1]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action (mobile keeps theme switch right next to + via tight spacing) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label={theme === 'dark' ? 'Attiva modalità chiara' : 'Attiva modalità scura'}
              className="lg:hidden min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#5A5A55] dark:text-[#D4D4D8]"
            >
              {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={() => openNewCapture(false, false)}
              className="min-h-[40px] px-4 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Nuova voce</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 lg:px-8 pt-5 lg:pt-7">
        {/* Desktop subtle workspace header row */}
        <div className="hidden lg:flex items-end justify-between gap-4 mb-6">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-[#141413] dark:text-[#F4F4F1]">
              {view === 'tasks' && 'Le tue attività'}
              {view === 'shopping' && 'Lista della spesa e liste'}
              {view === 'share' && 'Condivisione con codice'}
              {view === 'widgets' && 'Widget e guida smartphone'}
            </h1>
            <p className="mt-1 text-sm text-[#5A5A55] dark:text-[#A1A1AA]">
              {new Intl.DateTimeFormat('it-IT', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              }).format(new Date())}
              <span className="mx-2" aria-hidden="true">·</span>
              <span className="tabular-nums">
                {overdueCount > 0 ? `${overdueCount} in ritardo` : 'Nessun ritardo'}
              </span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>Salvataggio sul dispositivo</span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              className="min-h-[40px] px-3.5 rounded-xl border border-[#E4E4DF] dark:border-[#2A2D33] bg-white dark:bg-[#191B1F] text-xs font-medium text-[#141413] dark:text-[#F4F4F1] flex items-center gap-1.5 whitespace-nowrap hover:bg-stone-50 dark:hover:bg-stone-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              {theme === 'dark' ? 'Chiara' : 'Scura'}
            </button>
            <PWAInstallButton />
          </div>
        </div>

        {/* Mobile-only always-visible Urgentissimo card */}
        <div className="lg:hidden mb-4">
          <UrgentissimoPanel
            tasks={tasks}
            onToggleComplete={handleToggleTaskComplete}
            onEditTask={openEditTask}
            onAddUrgent={() => openNewCapture(true, false)}
            compact
          />
        </div>

        {/* 2-column responsive layout */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
          {/* Primary Column */}
          <div className="min-w-0">
            {view === 'tasks' && (
              <TaskBoard
                tasks={tasks}
                onToggleComplete={handleToggleTaskComplete}
                onToggleUrgent={handleToggleTaskUrgent}
                onDeleteTask={handleDeleteTask}
                onEditTask={openEditTask}
                onQuickSaveTask={(t) => handleSaveTask(t, true)}
                onClearCompleted={handleClearCompletedTasks}
              />
            )}

            {view === 'shopping' && (
              <ShoppingView
                lists={lists}
                activeListId={activeListId}
                initialDictation={pendingGroceryDictation}
                onConsumeInitialDictation={() => setPendingGroceryDictation('')}
                onSelectList={setActiveListId}
                onCreateList={handleCreateList}
                onDeleteList={handleDeleteList}
                onTogglePin={handleTogglePin}
                onShareList={handleShareList}
                onAddItems={handleAddItems}
                onToggleItem={handleToggleItem}
                onDeleteItem={handleDeleteItem}
                onClearChecked={handleClearChecked}
              />
            )}

            {view === 'share' && (
              <ShareView
                lists={lists}
                onJoinByCode={handleJoinByCode}
                onShareLocalList={handleShareList}
                onUnlinkSharedList={handleUnlinkSharedList}
                onOpenList={(id) => {
                  setActiveListId(id);
                  setView('shopping');
                }}
              />
            )}

            {view === 'widgets' && (
              <WidgetsAndGuideView
                tasks={tasks}
                lists={lists}
                theme={theme}
                onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                onTogglePin={handleTogglePin}
                onOpenList={(id) => {
                  setActiveListId(id);
                  setView('shopping');
                }}
                onOpenTasks={() => setView('tasks')}
                onQuickAdd={() => openNewCapture(false, true)}
              />
            )}
          </div>

          {/* Desktop Persistent Right Rail */}
          <aside className="hidden lg:flex flex-col gap-5 sticky top-20">
            <UrgentissimoPanel
              tasks={tasks}
              onToggleComplete={handleToggleTaskComplete}
              onEditTask={openEditTask}
              onAddUrgent={() => openNewCapture(true, false)}
            />

            {/* Pinned lists card */}
            <section className="rounded-2xl bg-white dark:bg-[#191B1F] border border-[#E4E4DF] dark:border-[#2A2D33] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-semibold text-[#141413] dark:text-[#F4F4F1] flex items-center gap-1.5">
                  <Pin className="w-4 h-4 text-[#1D4ED8] dark:text-blue-400" />
                  Liste fissate
                </h2>
                <button
                  type="button"
                  onClick={() => setView('shopping')}
                  className="text-xs font-medium text-[#1D4ED8] dark:text-blue-400 hover:underline"
                >
                  Tutte
                </button>
              </div>
              {pinnedLists.length === 0 ? (
                <p className="text-xs text-[#5A5A55] dark:text-[#A1A1AA]">
                  Fissa una lista dalla sezione Spesa per averla sempre a portata di mano qui.
                </p>
              ) : (
                <ul className="space-y-2">
                  {pinnedLists.map((list) => {
                    const remaining = list.items.filter((i) => !i.checked).length;
                    return (
                      <li key={list.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveListId(list.id);
                            setView('shopping');
                          }}
                          className="w-full p-3 rounded-xl bg-[#F6F6F4] dark:bg-[#111214] border border-[#E4E4DF] dark:border-[#2A2D33] hover:border-[#1D4ED8]/50 text-left flex items-center justify-between gap-3 transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#141413] dark:text-[#F4F4F1] truncate">
                              {list.name}
                            </p>
                            <p className="text-xs text-[#5A5A55] dark:text-[#A1A1AA] tabular-nums">
                              {remaining} da prendere
                              {list.shareCode ? ` · ${formatCodeDisplay(list.shareCode)}` : ''}
                            </p>
                          </div>
                          <ShoppingBasket className="w-4 h-4 text-[#5A5A55] dark:text-[#A1A1AA] shrink-0" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </aside>
        </div>
      </main>

      {/* Mobile Fixed Bottom Tab Bar (58px + safe area) */}
      <nav
        aria-label="Navigazione principale"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#191B1F]/95 backdrop-blur-md border-t border-[#E4E4DF] dark:border-[#2A2D33] pb-safe"
      >
        <div className="grid grid-cols-4 h-[58px]">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active
                    ? 'text-[#1D4ED8] dark:text-blue-400'
                    : 'text-[#5A5A55] dark:text-[#A1A1AA]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-medium tracking-tight">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Quick voice capture / edit modal */}
      <QuickCaptureModal
        isOpen={captureOpen}
        initialUrgent={captureUrgent}
        autoStartVoice={captureVoice}
        editingTask={editingTask}
        onClose={() => {
          setCaptureOpen(false);
          setEditingTask(null);
          setCaptureVoice(false);
        }}
        onSaveTask={handleSaveTask}
        onSwitchToShoppingDictation={(spokenText) => {
          setPendingGroceryDictation(spokenText);
          setView('shopping');
        }}
      />

      <OfflineIndicator />

      {/* Subtle toast feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#141413] dark:bg-[#F4F4F1] text-white dark:text-[#141413] text-xs font-medium shadow-lg whitespace-nowrap animate-fade-in"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
