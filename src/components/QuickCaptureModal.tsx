import React, {useEffect, useState} from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  Clock,
  Loader2,
  Mic,
  MicOff,
  Repeat,
  X,
} from 'lucide-react';
import {useOnlineStatus} from '../hooks/usePWAInstall';
import {useSpeechRecognition} from '../hooks/useSpeechRecognition';
import {
  createId,
  formatItalianDateTime,
  RECURRENCE_LABELS,
  type RecurrenceRule,
  type TaskItem,
} from '../types';
import {parseItalianTaskLocal} from '../utils/italianParser';
import {parseTaskWithAI} from '../utils/sharedApi';

interface QuickCaptureModalProps {
  isOpen: boolean;
  initialUrgent?: boolean;
  autoStartVoice?: boolean;
  editingTask?: TaskItem | null;
  onClose: () => void;
  onSaveTask: (task: TaskItem, isNew: boolean) => void;
  onSwitchToShoppingDictation?: (text: string) => void;
}

const RECURRENCE_OPTIONS: RecurrenceRule[] = [
  'none',
  'daily',
  'weekdays',
  'weekly',
  'biweekly',
  'monthly',
  'yearly',
  'custom',
];

export const QuickCaptureModal: React.FC<QuickCaptureModalProps> = ({
  isOpen,
  initialUrgent = false,
  autoStartVoice = false,
  editingTask = null,
  onClose,
  onSaveTask,
  onSwitchToShoppingDictation,
}) => {
  const isOnline = useOnlineStatus();
  const [rawInput, setRawInput] = useState('');
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('');
  const [recurrence, setRecurrence] = useState<RecurrenceRule>('none');
  const [customIntervalDays, setCustomIntervalDays] = useState<number>(3);
  const [urgent, setUrgent] = useState(initialUrgent);
  const [notes, setNotes] = useState('');
  const [detectedLabel, setDetectedLabel] = useState<string | null>(null);
  const [detectedSource, setDetectedSource] = useState<'ai' | 'local' | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [suggestShopping, setSuggestShopping] = useState(false);

  const runSmartParse = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setApiError(null);

    // Always show instant local preview first so the yellow card responds immediately
    const local = parseItalianTaskLocal(trimmed);
    setTitle(local.title);
    if (local.dueDate) setDueDate(local.dueDate);
    if (local.dueTime) setDueTime(local.dueTime);
    if (local.recurrence !== 'none') setRecurrence(local.recurrence);
    if (local.urgent) setUrgent(true);
    setDetectedLabel(local.detectedLabel);
    setDetectedSource('local');
    setSuggestShopping(local.suggestedKind === 'shopping');

    if (!isOnline) {
      return;
    }

    setIsAnalyzing(true);
    try {
      const ai = await parseTaskWithAI(trimmed);
      setTitle(ai.title || local.title);
      setDueDate(ai.dueDate || '');
      setDueTime(ai.dueTime || '');
      setRecurrence(ai.recurrence || 'none');
      if (ai.urgent) setUrgent(true);
      setDetectedLabel(ai.detectedLabel);
      setDetectedSource('ai');
      setSuggestShopping(ai.suggestedKind === 'shopping');
    } catch (err) {
      setApiError(
        err instanceof Error
          ? `${err.message} Mantenuta l’analisi locale rilevata.`
          : 'Analisi intelligente non disponibile.',
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const speech = useSpeechRecognition({
    continuous: false,
    onFinalTranscript: (spoken) => {
      setRawInput(spoken);
      void runSmartParse(spoken);
    },
  });

  useEffect(() => {
    if (!isOpen) {
      speech.stop();
      return;
    }
    setApiError(null);
    setSuggestShopping(false);
    speech.setError(null);
    if (editingTask) {
      setRawInput(editingTask.title);
      setTitle(editingTask.title);
      setDueDate(editingTask.dueDate || '');
      setDueTime(editingTask.dueTime || '');
      setRecurrence(editingTask.recurrence || 'none');
      setCustomIntervalDays(editingTask.customIntervalDays || 3);
      setUrgent(editingTask.urgent);
      setNotes(editingTask.notes || '');
      setDetectedLabel(
        editingTask.dueDate || editingTask.dueTime
          ? formatItalianDateTime(editingTask.dueDate, editingTask.dueTime)
          : null,
      );
      setDetectedSource(null);
    } else {
      setRawInput('');
      setTitle('');
      setDueDate('');
      setDueTime('');
      setRecurrence('none');
      setCustomIntervalDays(3);
      setUrgent(initialUrgent);
      setNotes('');
      setDetectedLabel(null);
      setDetectedSource(null);
      if (autoStartVoice) {
        const t = setTimeout(() => speech.start(), 160);
        return () => clearTimeout(t);
      }
    }
  }, [isOpen, editingTask, initialUrgent, autoStartVoice]);

  // Mirror interim speech transcript live into the input box
  useEffect(() => {
    if (speech.isListening && speech.transcript) {
      setRawInput(speech.transcript);
      const local = parseItalianTaskLocal(speech.transcript);
      if (local.detectedLabel) {
        setDetectedLabel(local.detectedLabel);
        setDetectedSource('local');
      }
    }
  }, [speech.isListening, speech.transcript]);

  if (!isOpen) return null;

  const liveYellowLabel =
    dueDate || dueTime ? formatItalianDateTime(dueDate || null, dueTime || null) : detectedLabel;

  const handleSave = (e?: React.FormEvent) => {
    e?.preventDefault();
    const finalTitle = (title.trim() || rawInput.trim()).slice(0, 200);
    if (!finalTitle) return;
    const now = new Date().toISOString();
    const task: TaskItem = editingTask
      ? {
          ...editingTask,
          title: finalTitle,
          dueDate: dueDate || null,
          dueTime: dueTime || null,
          urgent,
          recurrence,
          customIntervalDays: recurrence === 'custom' ? Math.max(1, customIntervalDays || 1) : undefined,
          notes: notes.trim() || undefined,
          updatedAt: now,
        }
      : {
          id: createId(),
          title: finalTitle,
          dueDate: dueDate || null,
          dueTime: dueTime || null,
          urgent,
          completed: false,
          completedAt: null,
          recurrence,
          customIntervalDays: recurrence === 'custom' ? Math.max(1, customIntervalDays || 1) : undefined,
          notes: notes.trim() || undefined,
          createdAt: now,
          updatedAt: now,
        };
    onSaveTask(task, !editingTask);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={editingTask ? 'Modifica attività' : 'Nuova attività'}
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#191B1F] border border-[#E4E4DF] dark:border-[#2A2D33] shadow-2xl animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile drag handle */}
        <div className="sm:hidden pt-3 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-stone-300 dark:bg-stone-700" />
        </div>

        <div className="px-5 pt-4 pb-3 flex items-center justify-between border-b border-[#E4E4DF] dark:border-[#2A2D33]">
          <h2 className="text-lg font-semibold tracking-tight text-[#141413] dark:text-[#F4F4F1]">
            {editingTask ? 'Modifica promemoria' : 'Nuova attività'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#5A5A55] dark:text-[#A1A1AA] hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4">
          {/* Voice dictation row */}
          {!editingTask && (
            <div className="space-y-2.5">
              <div className="flex items-stretch gap-2">
                <input
                  type="text"
                  value={rawInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setRawInput(val);
                    if (!title || title === rawInput) {
                      setTitle(val);
                    }
                    const local = parseItalianTaskLocal(val);
                    if (local.dueDate || local.dueTime || local.recurrence !== 'none' || local.urgent) {
                      setDetectedLabel(local.detectedLabel);
                      setDetectedSource('local');
                      if (local.dueDate) setDueDate(local.dueDate);
                      if (local.dueTime) setDueTime(local.dueTime);
                      if (local.recurrence !== 'none') setRecurrence(local.recurrence);
                      if (local.urgent) setUrgent(true);
                      setSuggestShopping(local.suggestedKind === 'shopping');
                    }
                  }}
                  placeholder="Es. Chiamare Marco domani alle 10:30"
                  className="flex-1 min-h-[48px] px-3.5 rounded-xl bg-[#F6F6F4] dark:bg-[#111214] border border-[#E4E4DF] dark:border-[#2A2D33] text-[15px] text-[#141413] dark:text-[#F4F4F1] placeholder:text-[#787872] dark:placeholder:text-[#71717A] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                />
                <button
                  type="button"
                  onClick={() => (speech.isListening ? speech.stop() : speech.start())}
                  aria-label={speech.isListening ? 'Ferma dettatura' : 'Detta a voce'}
                  className={`min-h-[48px] min-w-[48px] px-3 rounded-xl flex items-center justify-center transition-colors shrink-0 ${
                    speech.isListening
                      ? 'bg-red-600 text-white hover:bg-red-700'
                      : 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
                  }`}
                >
                  {speech.isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs text-[#5A5A55] dark:text-[#A1A1AA]">
                <span>
                  {speech.isListening
                    ? 'In ascolto… parla ora in italiano'
                    : isAnalyzing
                      ? 'Rilevamento data e ora in corso…'
                      : 'Parla o scrivi: data, ora e urgenza si compilano da sole'}
                </span>
                {rawInput.trim().length > 2 && !speech.isListening && (
                  <button
                    type="button"
                    onClick={() => void runSmartParse(rawInput)}
                    disabled={isAnalyzing}
                    className="whitespace-nowrap shrink-0 font-medium text-[#1D4ED8] dark:text-blue-400 hover:underline disabled:opacity-50"
                  >
                    {isAnalyzing ? 'Analizzo…' : 'Rileva ora'}
                  </button>
                )}
              </div>

              {speech.error && (
                <p className="text-xs text-red-700 dark:text-red-400">{speech.error}</p>
              )}
              {apiError && (
                <p className="text-xs text-amber-800 dark:text-amber-300">{apiError}</p>
              )}
            </div>
          )}

          {/* Yellow detected date/time card — signature feature */}
          {(liveYellowLabel || isAnalyzing) && (
            <div className="rounded-xl bg-[#FEF3C7] dark:bg-[#422F0A]/75 border border-[#F59E0B]/55 dark:border-[#D97706]/60 p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#F59E0B]/20 dark:bg-[#F59E0B]/25 flex items-center justify-center shrink-0">
                  {isAnalyzing ? (
                    <Loader2 className="w-4 h-4 text-[#92400E] dark:text-[#FDE68A] animate-spin" />
                  ) : (
                    <Calendar className="w-4 h-4 text-[#92400E] dark:text-[#FDE68A]" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#92400E] dark:text-[#FCD34D]">
                    Data e ora rilevate{detectedSource === 'local' && !isOnline ? ' · offline' : ''}
                  </p>
                  <p className="text-[15px] font-semibold text-[#451A03] dark:text-[#FEF3C7] truncate tabular-nums">
                    {liveYellowLabel || 'Analisi…'}
                    {recurrence !== 'none' ? ` · ${RECURRENCE_LABELS[recurrence]}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleSave()}
                disabled={!(title.trim() || rawInput.trim())}
                className="min-h-[40px] px-4 rounded-lg bg-[#451A03] dark:bg-[#FDE68A] text-[#FEF3C7] dark:text-[#451A03] text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:opacity-90 disabled:opacity-40 transition-opacity"
              >
                <Check className="w-4 h-4" />
                Salva
              </button>
            </div>
          )}

          {suggestShopping && !editingTask && onSwitchToShoppingDictation && rawInput.trim() && (
            <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-[#F6F6F4] dark:bg-[#111214] border border-[#E4E4DF] dark:border-[#2A2D33] text-xs">
              <span className="text-[#5A5A55] dark:text-[#A1A1AA]">
                Sembra una lista della spesa. Vuoi dividerla per reparti?
              </span>
              <button
                type="button"
                onClick={() => {
                  onSwitchToShoppingDictation(rawInput.trim());
                  onClose();
                }}
                className="font-semibold text-[#1D4ED8] dark:text-blue-400 whitespace-nowrap shrink-0 hover:underline"
              >
                Apri Spesa
              </button>
            </div>
          )}

          {/* Title */}
          <div>
            <label
              htmlFor="task-title-input"
              className="block text-xs font-medium text-[#5A5A55] dark:text-[#A1A1AA] mb-1.5"
            >
              Titolo attività
            </label>
            <input
              id="task-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Cosa devi ricordare?"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#111214] border border-[#E4E4DF] dark:border-[#2A2D33] text-[15px] text-[#141413] dark:text-[#F4F4F1] placeholder:text-[#787872] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>

          {/* Date & Time pickers */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="task-date-input"
                className="flex items-center gap-1.5 text-xs font-medium text-[#5A5A55] dark:text-[#A1A1AA] mb-1.5"
              >
                <Calendar className="w-3.5 h-3.5" />
                Data
              </label>
              <input
                id="task-date-input"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#111214] border border-[#E4E4DF] dark:border-[#2A2D33] text-sm text-[#141413] dark:text-[#F4F4F1] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>
            <div>
              <label
                htmlFor="task-time-input"
                className="flex items-center gap-1.5 text-xs font-medium text-[#5A5A55] dark:text-[#A1A1AA] mb-1.5"
              >
                <Clock className="w-3.5 h-3.5" />
                Ora
              </label>
              <input
                id="task-time-input"
                type="time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#111214] border border-[#E4E4DF] dark:border-[#2A2D33] text-sm text-[#141413] dark:text-[#F4F4F1] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>
          </div>

          {/* Recurrence & Urgency */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="task-recurrence"
                className="flex items-center gap-1.5 text-xs font-medium text-[#5A5A55] dark:text-[#A1A1AA] mb-1.5"
              >
                <Repeat className="w-3.5 h-3.5" />
                Ripeti
              </label>
              <select
                id="task-recurrence"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as RecurrenceRule)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#111214] border border-[#E4E4DF] dark:border-[#2A2D33] text-sm text-[#141413] dark:text-[#F4F4F1] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              >
                {RECURRENCE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {RECURRENCE_LABELS[opt]}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col justify-end">
              <button
                type="button"
                onClick={() => setUrgent((v) => !v)}
                aria-pressed={urgent}
                className={`min-h-[44px] px-3.5 rounded-xl border text-sm font-medium flex items-center justify-center gap-2 transition-colors ${
                  urgent
                    ? 'bg-red-600 text-white border-red-600 hover:bg-red-700'
                    : 'bg-white dark:bg-[#111214] text-[#141413] dark:text-[#F4F4F1] border-[#E4E4DF] dark:border-[#2A2D33] hover:bg-stone-50 dark:hover:bg-stone-800'
                }`}
              >
                <AlertTriangle className="w-4 h-4" />
                {urgent ? 'Segnato Urgentissimo' : 'Segna come Urgentissimo'}
              </button>
            </div>
          </div>

          {recurrence === 'custom' && (
            <div className="flex items-center gap-2 text-sm text-[#5A5A55] dark:text-[#A1A1AA]">
              <span>Ripeti ogni</span>
              <input
                type="number"
                min={1}
                max={365}
                value={customIntervalDays}
                onChange={(e) => setCustomIntervalDays(Math.max(1, Number(e.target.value) || 1))}
                className="w-20 min-h-[40px] px-3 rounded-lg bg-white dark:bg-[#111214] border border-[#E4E4DF] dark:border-[#2A2D33] text-[#141413] dark:text-[#F4F4F1] tabular-nums text-center"
              />
              <span>giorni</span>
            </div>
          )}

          {/* Notes */}
          <div>
            <label
              htmlFor="task-notes-input"
              className="block text-xs font-medium text-[#5A5A55] dark:text-[#A1A1AA] mb-1.5"
            >
              Note (opzionale)
            </label>
            <textarea
              id="task-notes-input"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Dettagli utili, indirizzo o telefono…"
              className="w-full p-3 rounded-xl bg-white dark:bg-[#111214] border border-[#E4E4DF] dark:border-[#2A2D33] text-sm text-[#141413] dark:text-[#F4F4F1] placeholder:text-[#787872] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] resize-none"
            />
          </div>

          <div className="pt-2 flex items-center gap-3 pb-safe">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] px-5 rounded-xl border border-[#E4E4DF] dark:border-[#2A2D33] text-sm font-medium text-[#5A5A55] dark:text-[#D4D4D8] hover:bg-stone-50 dark:hover:bg-stone-800 transition-colors"
            >
              Annulla
            </button>
            <button
              type="submit"
              disabled={!(title.trim() || rawInput.trim())}
              className="flex-1 min-h-[48px] px-5 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-40 transition-colors"
            >
              {editingTask ? 'Salva modifiche' : 'Salva attività'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
