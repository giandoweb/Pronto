import React from 'react';
import {
  AlertTriangle,
  Check,
  Info,
  Moon,
  Pin,
  PinOff,
  ShoppingBasket,
  Sun,
} from 'lucide-react';
import {
  formatItalianDateTime,
  isTaskOverdue,
  isTaskToday,
  type CustomList,
  type TaskItem,
} from '../types';
import {PWAInstallButton} from './PWAControls';

interface WidgetsAndGuideViewProps {
  tasks: TaskItem[];
  lists: CustomList[];
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onTogglePin: (listId: string) => void;
  onOpenList: (listId: string) => void;
  onOpenTasks: () => void;
  onQuickAdd: () => void;
}

export const WidgetsAndGuideView: React.FC<WidgetsAndGuideViewProps> = ({
  tasks,
  lists,
  theme,
  onToggleTheme,
  onTogglePin,
  onOpenList,
  onOpenTasks,
  onQuickAdd,
}) => {
  const overdueCount = tasks.filter((t) => isTaskOverdue(t)).length;
  const urgentTasks = tasks.filter((t) => !t.completed && t.urgent).slice(0, 2);
  const todayTasks = tasks.filter((t) => isTaskToday(t) && !t.urgent).slice(0, 2);
  const pinnedList = lists.find((l) => l.pinned) || lists[0];
  const remainingShopping = pinnedList
    ? pinnedList.items.filter((i) => !i.checked).slice(0, 3)
    : [];

  return (
    <div className="space-y-6">
      {/* Install & Theme card */}
      <section className="rounded-2xl bg-white dark:bg-[#191B1F] border border-[#E4E4DF] dark:border-[#2A2D33] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[#141413] dark:text-[#F4F4F1]">
              Home, widget e aspetto
            </h2>
            <p className="mt-0.5 text-sm text-[#5A5A55] dark:text-[#A1A1AA]">
              Installa Pronto sulla schermata Home e scegli la modalità chiara o scura.
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="min-h-[44px] px-4 rounded-xl border border-[#E4E4DF] dark:border-[#2A2D33] bg-[#F6F6F4] dark:bg-[#111214] text-sm font-medium text-[#141413] dark:text-[#F4F4F1] flex items-center justify-center gap-2 whitespace-nowrap shrink-0 hover:opacity-90"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            {theme === 'dark' ? 'Passa a chiara' : 'Passa a scura'}
          </button>
        </div>

        <PWAInstallButton />
      </section>

      {/* Live interactive widget previews */}
      <section className="space-y-3">
        <div className="px-1">
          <h3 className="text-[15px] font-semibold text-[#141413] dark:text-[#F4F4F1]">
            Anteprima widget in diretta
          </h3>
          <p className="text-xs text-[#5A5A55] dark:text-[#A1A1AA]">
            Si aggiornano con le tue attività reali. Puoi usarli dalla schermata Home del browser o aggiungendo Pronto alle scorciatoie.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Lock screen simulated preview */}
          <div className="rounded-3xl bg-[#0F1115] border border-stone-800 p-5 text-white flex flex-col justify-between min-h-[176px]">
            <div className="flex items-center justify-between text-xs text-stone-400">
              <span>Schermata di blocco</span>
              <span className="tabular-nums">
                {new Intl.DateTimeFormat('it-IT', {hour: '2-digit', minute: '2-digit'}).format(new Date())}
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenTasks}
              className="mt-4 text-left rounded-2xl bg-white/10 hover:bg-white/15 border border-white/10 p-3.5 transition-colors"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-stone-200">
                <span className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
                  Urgentissimo
                </span>
                <span className="tabular-nums text-red-300">
                  {overdueCount > 0 ? `${overdueCount} in ritardo` : `${urgentTasks.length} aperte`}
                </span>
              </div>
              <p className="mt-1.5 text-sm font-medium text-white truncate">
                {urgentTasks[0]?.title || todayTasks[0]?.title || 'Tutto sotto controllo'}
              </p>
            </button>
            <button
              type="button"
              onClick={onQuickAdd}
              className="mt-3 text-xs text-blue-300 hover:text-blue-200 font-medium text-left"
            >
              + Aggiungi promemoria rapido
            </button>
          </div>

          {/* Pinned list home widget preview */}
          <div className="rounded-3xl bg-white dark:bg-[#191B1F] border border-[#E4E4DF] dark:border-[#2A2D33] p-5 flex flex-col justify-between min-h-[176px]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <ShoppingBasket className="w-4 h-4 text-[#1D4ED8] dark:text-blue-400 shrink-0" />
                <span className="text-sm font-semibold text-[#141413] dark:text-[#F4F4F1] truncate">
                  {pinnedList?.name || 'Lista della spesa'}
                </span>
              </div>
              <span className="text-xs text-[#5A5A55] dark:text-[#A1A1AA] tabular-nums shrink-0">
                {pinnedList ? pinnedList.items.filter((i) => !i.checked).length : 0} da prendere
              </span>
            </div>

            <ul className="my-3 space-y-1.5">
              {remainingShopping.length === 0 ? (
                <li className="text-xs text-[#5A5A55] dark:text-[#A1A1AA]">
                  Nessun articolo mancante.
                </li>
              ) : (
                remainingShopping.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between text-sm text-[#141413] dark:text-[#F4F4F1]"
                  >
                    <span className="truncate">{item.name}</span>
                    {item.quantity && (
                      <span className="text-xs text-[#5A5A55] dark:text-[#A1A1AA] tabular-nums ml-2 shrink-0">
                        {item.quantity}
                      </span>
                    )}
                  </li>
                ))
              )}
            </ul>

            {pinnedList && (
              <button
                type="button"
                onClick={() => onOpenList(pinnedList.id)}
                className="text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline text-left"
              >
                Apri lista fissata →
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Today mini widget preview */}
      <section className="rounded-2xl bg-white dark:bg-[#191B1F] border border-[#E4E4DF] dark:border-[#2A2D33] p-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-semibold text-[#141413] dark:text-[#F4F4F1]">
            Riepilogo rapido Oggi
          </h3>
          <button
            type="button"
            onClick={onOpenTasks}
            className="text-xs font-medium text-[#1D4ED8] dark:text-blue-400 hover:underline"
          >
            Vedi tutto
          </button>
        </div>
        {urgentTasks.length === 0 && todayTasks.length === 0 ? (
          <p className="text-xs text-[#5A5A55] dark:text-[#A1A1AA]">
            Nessuna scadenza urgente per oggi.
          </p>
        ) : (
          <ul className="divide-y divide-[#E4E4DF]/70 dark:divide-[#2A2D33]">
            {[...urgentTasks, ...todayTasks].slice(0, 3).map((t) => (
              <li key={t.id} className="py-2 flex items-center justify-between gap-3 text-sm">
                <span className="truncate text-[#141413] dark:text-[#F4F4F1]">{t.title}</span>
                <span className="text-xs text-[#5A5A55] dark:text-[#A1A1AA] tabular-nums shrink-0">
                  {formatItalianDateTime(t.dueDate, t.dueTime) || 'Oggi'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Pin any list */}
      <section className="rounded-2xl bg-white dark:bg-[#191B1F] border border-[#E4E4DF] dark:border-[#2A2D33] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E4E4DF] dark:border-[#2A2D33]">
          <h3 className="text-[15px] font-semibold text-[#141413] dark:text-[#F4F4F1]">
            Fissa liste sulla Home
          </h3>
        </div>
        <ul className="divide-y divide-[#E4E4DF]/70 dark:divide-[#2A2D33]">
          {lists.map((list) => (
            <li key={list.id} className="px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#141413] dark:text-[#F4F4F1] truncate">
                  {list.name}
                </p>
                <p className="text-xs text-[#5A5A55] dark:text-[#A1A1AA] tabular-nums">
                  {list.items.length} articoli
                  {list.pinned ? ' · visibile in alto sulla Home' : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onTogglePin(list.id)}
                className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  list.pinned
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700/70 text-amber-900 dark:text-amber-200'
                    : 'border-[#E4E4DF] dark:border-[#2A2D33] text-[#5A5A55] dark:text-[#D4D4D8]'
                }`}
              >
                {list.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                {list.pinned ? 'Rimuovi' : 'Fissa'}
              </button>
            </li>
          ))}
        </ul>
      </section>

      {/* Honest explanation of Webapp vs Native App */}
      <section className="rounded-2xl bg-white dark:bg-[#191B1F] border border-[#E4E4DF] dark:border-[#2A2D33] p-5 space-y-4">
        <div className="flex items-start gap-2.5">
          <Info className="w-4 h-4 text-[#1D4ED8] dark:text-blue-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-[15px] font-semibold text-[#141413] dark:text-[#F4F4F1]">
              Cosa può fare questa webapp su smartphone
            </h3>
            <p className="mt-1 text-xs text-[#5A5A55] dark:text-[#A1A1AA]">
              Riepilogo trasparente tra funzioni subito attive nel browser e funzioni riservate alle app native su App Store.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div className="space-y-2">
            <p className="font-semibold text-[#141413] dark:text-[#F4F4F1]">
              Attivo subito qui
            </p>
            <ul className="space-y-1.5 text-xs text-[#3F3F3B] dark:text-[#D4D4D8]">
              {[
                'Dettatura vocale in italiano con rilevamento data e ora nel riquadro giallo',
                'Tutto su una schermata: In ritardo (rosso in cima), Oggi, In programma, Completate',
                'Riquadro Urgentissimo sempre accessibile',
                'Dettatura intera lista della spesa divisa in reparti',
                'Condivisione tra iPhone e Android tramite codice alfanumerico senza account',
                'Installazione su Home (icona dedicata e funzionamento offline)',
                'Modalità chiara e scura automatica o manuale',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2 pt-3 md:pt-0 border-t md:border-t-0 md:border-l border-[#E4E4DF] dark:border-[#2A2D33] md:pl-4">
            <p className="font-semibold text-[#141413] dark:text-[#F4F4F1]">
              Limiti dei browser mobili
            </p>
            <ul className="space-y-1.5 text-xs text-[#5A5A55] dark:text-[#A1A1AA] leading-relaxed">
              <li>
                • <strong>Widget reali su schermata di blocco iOS</strong>: Apple li consente solo alle app native scaricate da App Store. Qui hai le anteprime in diretta e le scorciatoie rapide sulla Home.
              </li>
              <li>
                • <strong>App Apple Watch dedicata</strong>: richiede una app iOS nativa; sul Watch puoi comunque aprire un link diretto in caso di necessità.
              </li>
              <li>
                • <strong>iCloud nativo</strong>: non accessibile dal web. Il codice alfanumerico di Pronto risolve lo stesso bisogno e funziona anche con chi ha Android o PC.
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
};
