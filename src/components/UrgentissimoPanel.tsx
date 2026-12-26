import React from 'react';
import {AlertTriangle, Check, Plus} from 'lucide-react';
import {formatItalianDateTime, isTaskOverdue, type TaskItem} from '../types';

interface UrgentissimoPanelProps {
  tasks: TaskItem[];
  onToggleComplete: (id: string) => void;
  onEditTask: (task: TaskItem) => void;
  onAddUrgent: () => void;
  compact?: boolean;
}

export const UrgentissimoPanel: React.FC<UrgentissimoPanelProps> = ({
  tasks,
  onToggleComplete,
  onEditTask,
  onAddUrgent,
  compact = false,
}) => {
  const urgentTasks = tasks
    .filter((t) => !t.completed && t.urgent)
    .sort((a, b) => {
      const ao = isTaskOverdue(a) ? 0 : 1;
      const bo = isTaskOverdue(b) ? 0 : 1;
      if (ao !== bo) return ao - bo;
      return (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99');
    });

  return (
    <section
      aria-label="Urgentissimo"
      className={`rounded-2xl bg-[#1C1414] dark:bg-[#231515] border border-red-900/50 dark:border-red-800/60 text-white ${
        compact ? 'p-3.5' : 'p-4'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
          <h2 className="text-[15px] font-semibold tracking-tight truncate">
            Urgentissimo
          </h2>
          <span className="text-xs text-red-300/90 tabular-nums shrink-0">
            · {urgentTasks.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onAddUrgent}
          className="min-h-[36px] px-3 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          Aggiungi
        </button>
      </div>

      {urgentTasks.length === 0 ? (
        <p className="mt-2.5 text-xs text-stone-300">
          Nessuna urgenza aperta. Tocca Aggiungi per fissare una priorità qui.
        </p>
      ) : (
        <ul className={`mt-3 divide-y divide-white/10 ${compact ? 'max-h-40 overflow-y-auto' : ''}`}>
          {urgentTasks.map((task) => {
            const overdue = isTaskOverdue(task);
            const when = formatItalianDateTime(task.dueDate, task.dueTime);
            return (
              <li key={task.id} className="flex items-center gap-2.5 py-2 first:pt-1 last:pb-0">
                <button
                  type="button"
                  onClick={() => onToggleComplete(task.id)}
                  aria-label={`Completa ${task.title}`}
                  className="min-h-[36px] min-w-[36px] -ml-1.5 flex items-center justify-center rounded-lg hover:bg-white/10 transition-colors shrink-0"
                >
                  <span className="w-5 h-5 rounded-full border-2 border-red-400 flex items-center justify-center">
                    <Check className="w-3 h-3 text-transparent" />
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onEditTask(task)}
                  className="flex-1 min-w-0 text-left py-0.5"
                >
                  <p className="text-sm font-medium text-white truncate">{task.title}</p>
                  {when && (
                    <p
                      className={`text-xs tabular-nums ${
                        overdue ? 'text-red-300 font-medium' : 'text-stone-300'
                      }`}
                    >
                      {overdue ? 'In ritardo · ' : ''}
                      {when}
                    </p>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
