import React, {useMemo, useState} from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Loader2,
  Mic,
  MicOff,
  Repeat,
  Trash2,
} from 'lucide-react';
import {useOnlineStatus} from '../hooks/usePWAInstall';
import {useSpeechRecognition} from '../hooks/useSpeechRecognition';
import {
  createId,
  formatItalianDateTime,
  isTaskOverdue,
  isTaskScheduled,
  isTaskToday,
  RECURRENCE_LABELS,
  type ParsedTaskResult,
  type TaskItem,
} from '../types';
import {parseItalianTaskLocal} from '../utils/italianParser';
import {parseTaskWithAI} from '../utils/sharedApi';

type FilterMode = 'all' | 'overdue' | 'today' | 'scheduled' | 'completed';

interface TaskBoardProps {
  tasks: TaskItem[];
  onToggleComplete: (id: string) => void;
  onToggleUrgent: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onEditTask: (task: TaskItem) => void;
  onQuickSaveTask: (task: TaskItem) => void;
  onClearCompleted: () => void;
}

export const TaskBoard: React.FC<TaskBoardProps> = ({
  tasks,
  onToggleComplete,
  onToggleUrgent,
  onDeleteTask,
  onEditTask,
  onQuickSaveTask,
  onClearCompleted,
}) => {
  const isOnline = useOnlineStatus();
  const [filter, setFilter] = useState<FilterMode>('all');
  const [completedOpen, setCompletedOpen] = useState(true);
  const [quickText, setQuickText] = useState('');
  const [preview, setPreview] = useState<ParsedTaskResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const analyzeQuick = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) {
      setPreview(null);
      return;
    }
    setErrorMsg(null);
    const local = parseItalianTaskLocal(trimmed);
    setPreview(local);

    if (!isOnline) return;
    setIsAnalyzing(true);
    try {
      const ai = await parseTaskWithAI(trimmed);
      setPreview(ai);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `${err.message} Puoi comunque salvare con i dati rilevati.`
          : 'Servizio di analisi non raggiungibile.',
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const speech = useSpeechRecognition({
    continuous: false,
    onFinalTranscript: (spoken) => {
      setQuickText(spoken);
      void analyzeQuick(spoken);
    },
  });

  const handleQuickInputChange = (val: string) => {
    setQuickText(val);
    setErrorMsg(null);
    if (!val.trim()) {
      setPreview(null);
      return;
    }
    const local = parseItalianTaskLocal(val);
    if (local.dueDate || local.dueTime || local.recurrence !== 'none' || local.urgent) {
      setPreview(local);
    } else {
      setPreview(null);
    }
  };

  const commitQuickTask = (e?: React.FormEvent) => {
    e?.preventDefault();
    const raw = quickText.trim();
    if (!raw && !preview) return;
    const parsed = preview ?? parseItalianTaskLocal(raw);
    const now = new Date().toISOString();
    const newTask: TaskItem = {
      id: createId(),
      title: parsed.title || raw,
      dueDate: parsed.dueDate,
      dueTime: parsed.dueTime,
      urgent: parsed.urgent,
      completed: false,
      completedAt: null,
      recurrence: parsed.recurrence,
      createdAt: now,
      updatedAt: now,
    };
    onQuickSaveTask(newTask);
    setQuickText('');
    setPreview(null);
    setErrorMsg(null);
  };

  const {overdue, today, scheduled, completed} = useMemo(() => {
    const o: TaskItem[] = [];
    const t: TaskItem[] = [];
    const s: TaskItem[] = [];
    const c: TaskItem[] = [];
    for (const task of tasks) {
      if (task.completed) c.push(task);
      else if (isTaskOverdue(task)) o.push(task);
      else if (isTaskToday(task)) t.push(task);
      else if (isTaskScheduled(task)) s.push(task);
    }
    const byDate = (a: TaskItem, b: TaskItem) => {
      const ad = `${a.dueDate || '9999-99-99'} ${a.dueTime || '23:59'}`;
      const bd = `${b.dueDate || '9999-99-99'} ${b.dueTime || '23:59'}`;
      return ad.localeCompare(bd);
    };
    o.sort(byDate);
    t.sort(byDate);
    s.sort(byDate);
    c.sort((a, b) => (b.completedAt || b.updatedAt).localeCompare(a.completedAt || a.updatedAt));
    return {overdue: o, today: t, scheduled: s, completed: c};
  }, [tasks]);

  const showSection = (key: Exclude<FilterMode, 'all'>) => filter === 'all' || filter === key;

  const renderTaskRow = (task: TaskItem, variant: 'overdue' | 'normal' | 'completed') => {
    const when = formatItalianDateTime(task.dueDate, task.dueTime);
    const repeatLabel =
      task.recurrence !== 'none'
        ? task.recurrence === 'custom'
          ? `Ogni ${task.customIntervalDays || 3} giorni`
          : RECURRENCE_LABELS[task.recurrence]
        : '';

    return (
      <li
        key={task.id}
        className={`flex items-start gap-3 px-4 py-3 transition-colors ${
          variant === 'overdue'
            ? 'hover:bg-red-100/60 dark:hover:bg-red-900/30'
            : 'hover:bg-stone-50 dark:hover:bg-white/[0.03]'
        }`}
      >
        <button
          type="button"
          onClick={() => onToggleComplete(task.id)}
          aria-label={task.completed ? `Segna da fare ${task.title}` : `Completa ${task.title}`}
          className="min-h-[44px] min-w-[44px] -ml-2 -my-1.5 flex items-center justify-center rounded-xl shrink-0"
        >
          <span
            className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors ${
              task.completed
                ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                : variant === 'overdue'
                  ? 'border-red-600 dark:border-red-400 bg-white/70 dark:bg-transparent'
                  : 'border-stone-300 dark:border-stone-600 hover:border-[#1D4ED8]'
            }`}
          >
            {task.completed && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onEditTask(task)}
          className="flex-1 min-w-0 text-left pt-1"
        >
          <p
            className={`text-[15px] leading-snug ${
              task.completed
                ? 'line-through text-[#787872] dark:text-[#71717A]'
                : variant === 'overdue'
                  ? 'font-semibold text-red-950 dark:text-red-100'
                  : 'font-medium text-[#141413] dark:text-[#F4F4F1]'
            }`}
          >
            {task.title}
          </p>
          {(when || repeatLabel || task.urgent) && (
            <p
              className={`mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs tabular-nums ${
                variant === 'overdue'
                  ? 'text-red-700 dark:text-red-300 font-medium'
                  : 'text-[#5A5A55] dark:text-[#A1A1AA]'
              }`}
            >
              {variant === 'overdue' && <span>In ritardo</span>}
              {variant === 'overdue' && when && <span aria-hidden="true">·</span>}
              {when && <span>{when}</span>}
              {repeatLabel && (
                <>
                  {(when || variant === 'overdue') && <span aria-hidden="true">·</span>}
                  <span className="inline-flex items-center gap-1">
                    <Repeat className="w-3 h-3" />
                    {repeatLabel}
                  </span>
                </>
              )}
              {task.urgent && !task.completed && (
                <>
                  {(when || repeatLabel || variant === 'overdue') && <span aria-hidden="true">·</span>}
                  <span className="font-semibold text-red-700 dark:text-red-400">Urgentissimo</span>
                </>
              )}
            </p>
          )}
        </button>

        <div className="flex items-center shrink-0 -mr-2 -my-1.5">
          {!task.completed && (
            <button
              type="button"
              onClick={() => onToggleUrgent(task.id)}
              aria-label={task.urgent ? 'Rimuovi da Urgentissimo' : 'Sposta in Urgentissimo'}
              title={task.urgent ? 'Rimuovi da Urgentissimo' : 'Segna come Urgentissimo'}
              className={`min-h-[44px] min-w-[40px] flex items-center justify-center rounded-xl transition-colors ${
                task.urgent
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-stone-400 dark:text-stone-500 hover:text-red-600 dark:hover:text-red-400'
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onDeleteTask(task.id)}
            aria-label={`Elimina ${task.title}`}
            className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-xl text-stone-400 dark:text-stone-500 hover:text-red-600 dark:hover:text-red-400 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </li>
    );
  };

  return (
    <div className="space-y-5">
      {/* Inline quick voice & text bar */}
      <div className="rounded-2xl bg-white dark:bg-[#191B1F] border border-[#E4E4DF] dark:border-[#2A2D33] p-3.5 sm:p-4 space-y-3">
        <form onSubmit={commitQuickTask} className="flex items-center gap-2">
          <input
            type="text"
            value={speech.isListening && speech.transcript ? speech.transcript : quickText}
            onChange={(e) => handleQuickInputChange(e.target.value)}
            placeholder="Scrivi o detta: es. «Medico giovedì alle 16:30»"
            className="flex-1 min-w-0 min-h-[48px] px-3.5 rounded-xl bg-[#F6F6F4] dark:bg-[#111214] border border-[#E4E4DF] dark:border-[#2A2D33] text-[15px] text-[#141413] dark:text-[#F4F4F1] placeholder:text-[#787872] dark:placeholder:text-[#71717A] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
          />
          <button
            type="button"
            onClick={() => (speech.isListening ? speech.stop() : speech.start())}
            aria-label={speech.isListening ? 'Ferma microfono' : 'Aggiungi a voce'}
            className={`min-h-[48px] min-w-[48px] rounded-xl flex items-center justify-center shrink-0 transition-colors ${
              speech.isListening
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
            }`}
          >
            {speech.isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>
          {quickText.trim() && !preview?.detectedLabel && (
            <button
              type="submit"
              className="min-h-[48px] px-4 rounded-xl bg-[#141413] dark:bg-[#F4F4F1] text-white dark:text-[#141413] text-sm font-semibold whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
            >
              Salva
            </button>
          )}
        </form>

        {/* Live yellow detected date/time card */}
        {(preview?.detectedLabel || isAnalyzing) && (
          <div className="rounded-xl bg-[#FEF3C7] dark:bg-[#422F0A]/80 border border-[#F59E0B]/60 dark:border-[#D97706]/60 px-3.5 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-[#F59E0B]/20 flex items-center justify-center shrink-0">
                {isAnalyzing ? (
                  <Loader2 className="w-4 h-4 text-[#92400E] dark:text-[#FDE68A] animate-spin" />
                ) : (
                  <Calendar className="w-4 h-4 text-[#92400E] dark:text-[#FDE68A]" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#92400E] dark:text-[#FCD34D]">
                  Rilevato dal testo · {preview?.title || quickText}
                </p>
                <p className="text-[15px] font-semibold text-[#451A03] dark:text-[#FEF3C7] truncate tabular-nums">
                  {preview?.detectedLabel || 'Analisi data e ora…'}
                  {preview && preview.recurrence !== 'none'
                    ? ` · ${RECURRENCE_LABELS[preview.recurrence]}`
                    : ''}
                  {preview?.urgent ? ' · Urgentissimo' : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => commitQuickTask()}
              className="min-h-[40px] px-4 rounded-lg bg-[#451A03] dark:bg-[#FDE68A] text-[#FEF3C7] dark:text-[#451A03] text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
            >
              <Check className="w-4 h-4" />
              Salva
            </button>
          </div>
        )}

        {speech.isListening && (
          <p className="text-xs font-medium text-red-600 dark:text-red-400">
            In ascolto… pronuncia attività, giorno e ora (es. «Pagare assicurazione lunedì alle 9»).
          </p>
        )}
        {speech.error && <p className="text-xs text-red-700 dark:text-red-400">{speech.error}</p>}
        {errorMsg && <p className="text-xs text-amber-800 dark:text-amber-300">{errorMsg}</p>}
      </div>

      {/* Filter segmented bar */}
      <div
        role="tablist"
        aria-label="Filtra attività"
        className="flex items-center gap-1 p-1 rounded-xl bg-stone-200/70 dark:bg-[#191B1F] border border-transparent dark:border-[#2A2D33] overflow-x-auto"
      >
        {(
          [
            {id: 'all', label: 'Tutte', count: overdue.length + today.length + scheduled.length},
            {id: 'overdue', label: 'In ritardo', count: overdue.length},
            {id: 'today', label: 'Oggi', count: today.length},
            {id: 'scheduled', label: 'In programma', count: scheduled.length},
            {id: 'completed', label: 'Completate', count: completed.length},
          ] as Array<{id: FilterMode; label: string; count: number}>
        ).map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(tab.id)}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors tabular-nums ${
                active
                  ? 'bg-white dark:bg-[#2A2D33] text-[#141413] dark:text-[#F4F4F1] shadow-sm'
                  : 'text-[#5A5A55] dark:text-[#A1A1AA] hover:text-[#141413] dark:hover:text-[#F4F4F1]'
              }`}
            >
              <span>{tab.label}</span>
              <span className={tab.id === 'overdue' && tab.count > 0 ? 'text-red-600 dark:text-red-400 font-semibold' : 'opacity-70'}>
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* IN RITARDO — always pinned red at top */}
      {showSection('overdue') && overdue.length > 0 && (
        <section
          aria-label="Attività in ritardo"
          className="rounded-2xl bg-[#FEF2F2] dark:bg-[#2A1416] border border-red-300 dark:border-red-800/80 overflow-hidden"
        >
          <div className="px-4 py-3 flex items-center justify-between border-b border-red-200 dark:border-red-900/60">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
              <h2 className="text-[15px] font-semibold text-red-900 dark:text-red-100">
                In ritardo
              </h2>
              <span className="text-xs text-red-700 dark:text-red-300 tabular-nums">
                · {overdue.length}
              </span>
            </div>
            <span className="text-xs text-red-700 dark:text-red-300">Sempre in cima</span>
          </div>
          <ul className="divide-y divide-red-200/70 dark:divide-red-900/50">
            {overdue.map((t) => renderTaskRow(t, 'overdue'))}
          </ul>
        </section>
      )}

      {/* OGGI */}
      {showSection('today') && (
        <section
          aria-label="Attività di oggi"
          className="rounded-2xl bg-white dark:bg-[#191B1F] border border-[#E4E4DF] dark:border-[#2A2D33] overflow-hidden"
        >
          <div className="px-4 py-3 flex items-center justify-between border-b border-[#E4E4DF] dark:border-[#2A2D33]">
            <h2 className="text-[15px] font-semibold text-[#141413] dark:text-[#F4F4F1]">
              Oggi
              <span className="ml-2 text-xs font-normal text-[#5A5A55] dark:text-[#A1A1AA] tabular-nums">
                · {today.length}
              </span>
            </h2>
          </div>
          {today.length === 0 ? (
            <p className="px-4 py-6 text-sm text-[#5A5A55] dark:text-[#A1A1AA]">
              Nessuna attività prevista per oggi.
            </p>
          ) : (
            <ul className="divide-y divide-[#E4E4DF]/70 dark:divide-[#2A2D33]">
              {today.map((t) => renderTaskRow(t, 'normal'))}
            </ul>
          )}
        </section>
      )}

      {/* IN PROGRAMMA */}
      {showSection('scheduled') && (
        <section
          aria-label="Attività in programma"
          className="rounded-2xl bg-white dark:bg-[#191B1F] border border-[#E4E4DF] dark:border-[#2A2D33] overflow-hidden"
        >
          <div className="px-4 py-3 flex items-center justify-between border-b border-[#E4E4DF] dark:border-[#2A2D33]">
            <h2 className="text-[15px] font-semibold text-[#141413] dark:text-[#F4F4F1]">
              In programma
              <span className="ml-2 text-xs font-normal text-[#5A5A55] dark:text-[#A1A1AA] tabular-nums">
                · {scheduled.length}
              </span>
            </h2>
          </div>
          {scheduled.length === 0 ? (
            <p className="px-4 py-6 text-sm text-[#5A5A55] dark:text-[#A1A1AA]">
              Nessuna attività futura programmata.
            </p>
          ) : (
            <ul className="divide-y divide-[#E4E4DF]/70 dark:divide-[#2A2D33]">
              {scheduled.map((t) => renderTaskRow(t, 'normal'))}
            </ul>
          )}
        </section>
      )}

      {/* COMPLETATE */}
      {showSection('completed') && (
        <section
          aria-label="Attività completate"
          className="rounded-2xl bg-white dark:bg-[#191B1F] border border-[#E4E4DF] dark:border-[#2A2D33] overflow-hidden"
        >
          <div className="px-4 py-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setCompletedOpen((v) => !v)}
              className="min-h-[40px] flex items-center gap-2 text-[15px] font-semibold text-[#5A5A55] dark:text-[#A1A1AA]"
            >
              {completedOpen ? (
                <ChevronDown className="w-4 h-4" />
              ) : (
                <ChevronRight className="w-4 h-4" />
              )}
              <span>Completate</span>
              <span className="text-xs font-normal tabular-nums">· {completed.length}</span>
            </button>
            {completed.length > 0 && (
              <button
                type="button"
                onClick={onClearCompleted}
                className="min-h-[36px] px-3 rounded-lg text-xs font-medium text-[#5A5A55] dark:text-[#A1A1AA] hover:text-red-600 dark:hover:text-red-400 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
              >
                Svuota
              </button>
            )}
          </div>
          {completedOpen && completed.length > 0 && (
            <ul className="border-t border-[#E4E4DF] dark:border-[#2A2D33] divide-y divide-[#E4E4DF]/70 dark:divide-[#2A2D33]">
              {completed.map((t) => renderTaskRow(t, 'completed'))}
            </ul>
          )}
          {completedOpen && completed.length === 0 && (
            <p className="px-4 pb-4 pt-1 text-sm text-[#787872] dark:text-[#71717A]">
              Le attività che completi compariranno qui.
            </p>
          )}
        </section>
      )}
    </div>
  );
};
