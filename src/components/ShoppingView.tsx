import React, {useMemo, useState} from 'react';
import {
  Check,
  Copy,
  Loader2,
  Mic,
  MicOff,
  Pin,
  PinOff,
  Plus,
  Share2,
  Trash2,
} from 'lucide-react';
import {useOnlineStatus} from '../hooks/usePWAInstall';
import {useSpeechRecognition} from '../hooks/useSpeechRecognition';
import {
  CATEGORY_META,
  createId,
  formatCodeDisplay,
  type CustomList,
  type GroceryCategory,
  type ShoppingItem,
} from '../types';
import {categorizeGroceryLocal, parseGroceryListLocal} from '../utils/italianParser';
import {parseGroceryWithAI} from '../utils/sharedApi';

interface ShoppingViewProps {
  lists: CustomList[];
  activeListId: string;
  initialDictation?: string;
  onConsumeInitialDictation?: () => void;
  onSelectList: (id: string) => void;
  onCreateList: (name: string) => void;
  onDeleteList: (id: string) => void;
  onTogglePin: (id: string) => void;
  onShareList: (list: CustomList) => Promise<void>;
  onAddItems: (listId: string, items: ShoppingItem[]) => Promise<void>;
  onToggleItem: (listId: string, itemId: string) => Promise<void>;
  onDeleteItem: (listId: string, itemId: string) => Promise<void>;
  onClearChecked: (listId: string) => Promise<void>;
}

const ORDERED_CATEGORIES = (Object.keys(CATEGORY_META) as GroceryCategory[]).sort(
  (a, b) => CATEGORY_META[a].order - CATEGORY_META[b].order,
);

export const ShoppingView: React.FC<ShoppingViewProps> = ({
  lists,
  activeListId,
  initialDictation = '',
  onConsumeInitialDictation,
  onSelectList,
  onCreateList,
  onDeleteList,
  onTogglePin,
  onShareList,
  onAddItems,
  onToggleItem,
  onDeleteItem,
  onClearChecked,
}) => {
  const isOnline = useOnlineStatus();
  const activeList = lists.find((l) => l.id === activeListId) || lists[0];

  const [dictateText, setDictateText] = useState(initialDictation);
  const [isCategorizing, setIsCategorizing] = useState(false);
  const [dictateError, setDictateError] = useState<string | null>(null);
  const [lastAddedCount, setLastAddedCount] = useState<number | null>(null);

  const [manualName, setManualName] = useState('');
  const [manualQty, setManualQty] = useState('');
  const [manualCategory, setManualCategory] = useState<GroceryCategory>('altro');
  const [newListName, setNewListName] = useState('');
  const [showNewListForm, setShowNewListForm] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  React.useEffect(() => {
    if (initialDictation) {
      setDictateText(initialDictation);
      onConsumeInitialDictation?.();
    }
  }, [initialDictation, onConsumeInitialDictation]);

  const handleDictateSubmit = async (textOverride?: string) => {
    const raw = (textOverride ?? dictateText).trim();
    if (!raw || !activeList) return;
    setDictateError(null);
    setLastAddedCount(null);

    const now = new Date().toISOString();
    if (!isOnline) {
      const localItems = parseGroceryListLocal(raw);
      if (localItems.length === 0) return;
      await onAddItems(
        activeList.id,
        localItems.map((i) => ({
          id: createId(),
          name: i.name,
          quantity: i.quantity,
          category: i.category,
          checked: false,
          createdAt: now,
          updatedAt: now,
        })),
      );
      setDictateText('');
      setLastAddedCount(localItems.length);
      return;
    }

    setIsCategorizing(true);
    try {
      const parsed = await parseGroceryWithAI(raw);
      if (parsed.length === 0) {
        setDictateError('Nessun prodotto riconosciuto. Prova a separarli con una virgola.');
        return;
      }
      await onAddItems(
        activeList.id,
        parsed.map((i) => ({
          id: createId(),
          name: i.name,
          quantity: i.quantity,
          category: i.category,
          checked: false,
          createdAt: now,
          updatedAt: now,
        })),
      );
      setDictateText('');
      setLastAddedCount(parsed.length);
    } catch (err) {
      const localItems = parseGroceryListLocal(raw);
      if (localItems.length > 0) {
        await onAddItems(
          activeList.id,
          localItems.map((i) => ({
            id: createId(),
            name: i.name,
            quantity: i.quantity,
            category: i.category,
            checked: false,
            createdAt: now,
            updatedAt: now,
          })),
        );
        setDictateText('');
        setLastAddedCount(localItems.length);
      }
      setDictateError(
        err instanceof Error
          ? `${err.message} Prodotti suddivisi localmente.`
          : 'Suddivisione locale applicata.',
      );
    } finally {
      setIsCategorizing(false);
    }
  };

  const speech = useSpeechRecognition({
    continuous: false,
    onFinalTranscript: (spoken) => {
      setDictateText(spoken);
      void handleDictateSubmit(spoken);
    },
  });

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = manualName.trim();
    if (!name || !activeList) return;
    const now = new Date().toISOString();
    const resolvedCategory =
      manualCategory === 'altro' ? categorizeGroceryLocal(name) : manualCategory;
    await onAddItems(activeList.id, [
      {
        id: createId(),
        name: name.charAt(0).toUpperCase() + name.slice(1),
        quantity: manualQty.trim(),
        category: resolvedCategory,
        checked: false,
        createdAt: now,
        updatedAt: now,
      },
    ]);
    setManualName('');
    setManualQty('');
    setManualCategory('altro');
  };

  const handleCreateListSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newListName.trim();
    if (!trimmed) return;
    onCreateList(trimmed);
    setNewListName('');
    setShowNewListForm(false);
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(formatCodeDisplay(code));
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore
    }
  };

  const grouped = useMemo(() => {
    const map = new Map<GroceryCategory, ShoppingItem[]>();
    for (const item of activeList?.items || []) {
      const list = map.get(item.category) || [];
      list.push(item);
      map.set(item.category, list);
    }
    return ORDERED_CATEGORIES.filter((cat) => (map.get(cat)?.length || 0) > 0).map((cat) => ({
      category: cat,
      meta: CATEGORY_META[cat],
      items: (map.get(cat) || []).sort((a, b) => Number(a.checked) - Number(b.checked)),
    }));
  }, [activeList?.items]);

  const totalCount = activeList?.items.length || 0;
  const checkedCount = activeList?.items.filter((i) => i.checked).length || 0;

  if (!activeList) return null;

  return (
    <div className="space-y-5">
      {/* List selector row */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {lists.map((l) => {
          const isActive = l.id === activeList.id;
          return (
            <button
              key={l.id}
              type="button"
              onClick={() => onSelectList(l.id)}
              className={`min-h-[40px] px-3.5 rounded-xl border text-sm font-medium whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors ${
                isActive
                  ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                  : 'bg-white dark:bg-[#191B1F] text-[#141413] dark:text-[#F4F4F1] border-[#E4E4DF] dark:border-[#2A2D33] hover:bg-stone-50 dark:hover:bg-stone-800'
              }`}
            >
              {l.pinned && <Pin className="w-3.5 h-3.5 shrink-0" />}
              <span>{l.name}</span>
              {l.shareCode && <Share2 className="w-3.5 h-3.5 opacity-80 shrink-0" />}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setShowNewListForm((v) => !v)}
          className="min-h-[40px] px-3 rounded-xl border border-dashed border-stone-300 dark:border-stone-700 text-sm font-medium text-[#5A5A55] dark:text-[#A1A1AA] hover:text-[#141413] dark:hover:text-[#F4F4F1] whitespace-nowrap shrink-0 flex items-center gap-1"
        >
          <Plus className="w-4 h-4" />
          Nuova lista
        </button>
      </div>

      {showNewListForm && (
        <form
          onSubmit={handleCreateListSubmit}
          className="flex items-center gap-2 p-3 rounded-2xl bg-white dark:bg-[#191B1F] border border-[#E4E4DF] dark:border-[#2A2D33]"
        >
          <input
            type="text"
            value={newListName}
            onChange={(e) => setNewListName(e.target.value)}
            placeholder="Es. Farmacia, Spesa weekend, Casa…"
            className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#F6F6F4] dark:bg-[#111214] border border-[#E4E4DF] dark:border-[#2A2D33] text-sm text-[#141413] dark:text-[#F4F4F1]"
          />
          <button
            type="submit"
            className="min-h-[44px] px-4 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold whitespace-nowrap shrink-0"
          >
            Crea
          </button>
        </form>
      )}

      {/* Active list toolbar */}
      <div className="rounded-2xl bg-white dark:bg-[#191B1F] border border-[#E4E4DF] dark:border-[#2A2D33] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold tracking-tight text-[#141413] dark:text-[#F4F4F1] truncate">
            {activeList.name}
          </h2>
          <p className="mt-0.5 text-xs text-[#5A5A55] dark:text-[#A1A1AA] tabular-nums">
            {checkedCount} di {totalCount} presi
            {activeList.shareCode ? (
              <>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => void handleCopyCode(activeList.shareCode!)}
                  className="inline-flex items-center gap-1 font-mono font-medium text-[#1D4ED8] dark:text-blue-400 hover:underline"
                >
                  Codice {formatCodeDisplay(activeList.shareCode)}
                  {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                </button>
              </>
            ) : (
              <>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span>Solo su questo dispositivo</span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => onTogglePin(activeList.id)}
            className={`min-h-[40px] px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              activeList.pinned
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700/70 text-amber-900 dark:text-amber-200'
                : 'border-[#E4E4DF] dark:border-[#2A2D33] text-[#5A5A55] dark:text-[#D4D4D8] hover:bg-stone-50 dark:hover:bg-stone-800'
            }`}
          >
            {activeList.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
            {activeList.pinned ? 'Fissata' : 'Fissa'}
          </button>

          <button
            type="button"
            disabled={isSharing}
            onClick={async () => {
              setIsSharing(true);
              try {
                await onShareList(activeList);
              } finally {
                setIsSharing(false);
              }
            }}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap hover:bg-[#1E40AF] disabled:opacity-50 transition-colors"
          >
            {isSharing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Share2 className="w-3.5 h-3.5" />}
            {activeList.shareCode ? 'Gestisci codice' : 'Condividi'}
          </button>

          {lists.length > 1 && (
            <button
              type="button"
              onClick={() => onDeleteList(activeList.id)}
              aria-label={`Elimina lista ${activeList.name}`}
              className="min-h-[40px] min-w-[40px] rounded-xl border border-[#E4E4DF] dark:border-[#2A2D33] flex items-center justify-center text-stone-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Dictate entire shopping list card */}
      <div className="rounded-2xl bg-[#FEF9E7] dark:bg-[#2B2412] border border-amber-300/80 dark:border-amber-700/60 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-semibold text-[#451A03] dark:text-[#FEF3C7]">
              Detta tutta la spesa in una volta
            </h3>
            <p className="text-xs text-[#78350F] dark:text-[#FDE68A]/85">
              Suddivide automaticamente gli articoli in latticini, carne, verdura e altri reparti.
            </p>
          </div>
          <button
            type="button"
            onClick={() => (speech.isListening ? speech.stop() : speech.start())}
            aria-label={speech.isListening ? 'Ferma dettatura spesa' : 'Detta lista della spesa'}
            className={`min-h-[48px] min-w-[48px] rounded-xl flex items-center justify-center shrink-0 transition-colors ${
              speech.isListening
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'bg-[#451A03] dark:bg-[#FDE68A] text-[#FEF3C7] dark:text-[#451A03] hover:opacity-90'
            }`}
          >
            {speech.isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <textarea
            rows={2}
            value={speech.isListening && speech.transcript ? speech.transcript : dictateText}
            onChange={(e) => setDictateText(e.target.value)}
            placeholder="Es. 2 litri di latte, yogurt greco, petto di pollo, zucchine, mele, pane integrale, sapone piatti…"
            className="flex-1 p-3 rounded-xl bg-white dark:bg-[#19160E] border border-amber-300/80 dark:border-amber-700/60 text-sm text-[#141413] dark:text-[#FEF3C7] placeholder:text-[#787872] dark:placeholder:text-[#A8A29E] focus:outline-none focus:ring-2 focus:ring-amber-600 resize-none"
          />
          <button
            type="button"
            disabled={!dictateText.trim() || isCategorizing}
            onClick={() => void handleDictateSubmit()}
            className="min-h-[44px] px-4 rounded-xl bg-[#451A03] dark:bg-[#FDE68A] text-[#FEF3C7] dark:text-[#451A03] text-sm font-semibold whitespace-nowrap shrink-0 flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-40 transition-opacity"
          >
            {isCategorizing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Divido…
              </>
            ) : (
              'Aggiungi per reparto'
            )}
          </button>
        </div>

        {lastAddedCount !== null && (
          <p className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
            Aggiunti {lastAddedCount} articoli suddivisi per categoria.
          </p>
        )}
        {speech.error && <p className="text-xs text-red-700 dark:text-red-300">{speech.error}</p>}
        {dictateError && <p className="text-xs text-amber-900 dark:text-amber-200">{dictateError}</p>}
      </div>

      {/* Quick single item add */}
      <form
        onSubmit={(e) => void handleManualAdd(e)}
        className="rounded-2xl bg-white dark:bg-[#191B1F] border border-[#E4E4DF] dark:border-[#2A2D33] p-3 grid grid-cols-1 sm:grid-cols-[1fr_110px_145px_auto] gap-2"
      >
        <input
          type="text"
          value={manualName}
          onChange={(e) => setManualName(e.target.value)}
          placeholder="Aggiungi un prodotto…"
          className="min-h-[44px] px-3 rounded-xl bg-[#F6F6F4] dark:bg-[#111214] border border-[#E4E4DF] dark:border-[#2A2D33] text-sm text-[#141413] dark:text-[#F4F4F1] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
        />
        <input
          type="text"
          value={manualQty}
          onChange={(e) => setManualQty(e.target.value)}
          placeholder="Qtà (es. 2 L)"
          className="min-h-[44px] px-3 rounded-xl bg-[#F6F6F4] dark:bg-[#111214] border border-[#E4E4DF] dark:border-[#2A2D33] text-sm text-[#141413] dark:text-[#F4F4F1] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
        />
        <select
          value={manualCategory}
          onChange={(e) => setManualCategory(e.target.value as GroceryCategory)}
          aria-label="Categoria prodotto"
          className="min-h-[44px] px-3 rounded-xl bg-[#F6F6F4] dark:bg-[#111214] border border-[#E4E4DF] dark:border-[#2A2D33] text-sm text-[#141413] dark:text-[#F4F4F1] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
        >
          {ORDERED_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat === 'altro' ? 'Auto / Altro' : CATEGORY_META[cat].shortLabel}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={!manualName.trim()}
          className="min-h-[44px] px-4 rounded-xl bg-[#141413] dark:bg-[#F4F4F1] text-white dark:text-[#141413] text-sm font-semibold whitespace-nowrap disabled:opacity-40 transition-opacity"
        >
          Aggiungi
        </button>
      </form>

      {/* Grouped aisles */}
      {grouped.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#191B1F] border border-[#E4E4DF] dark:border-[#2A2D33] px-5 py-10 text-center">
          <p className="text-sm text-[#5A5A55] dark:text-[#A1A1AA]">
            Questa lista è ancora vuota. Detta gli articoli nel riquadro giallo qui sopra oppure aggiungili uno alla volta.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {grouped.map(({category, meta, items}) => {
            const done = items.filter((i) => i.checked).length;
            return (
              <section
                key={category}
                className="rounded-2xl bg-white dark:bg-[#191B1F] border border-[#E4E4DF] dark:border-[#2A2D33] overflow-hidden"
              >
                <div className="px-4 py-2.5 flex items-center justify-between border-b border-[#E4E4DF] dark:border-[#2A2D33]">
                  <h3 className={`text-sm font-semibold ${meta.accentClass}`}>{meta.label}</h3>
                  <span className="text-xs text-[#5A5A55] dark:text-[#A1A1AA] tabular-nums">
                    {done}/{items.length}
                  </span>
                </div>
                <ul className="divide-y divide-[#E4E4DF]/70 dark:divide-[#2A2D33]">
                  {items.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center gap-3 px-4 py-2.5 hover:bg-stone-50 dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => void onToggleItem(activeList.id, item.id)}
                        aria-label={item.checked ? `Ripristina ${item.name}` : `Segna preso ${item.name}`}
                        className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-xl shrink-0"
                      >
                        <span
                          className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-colors ${
                            item.checked
                              ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                              : 'border-stone-300 dark:border-stone-600'
                          }`}
                        >
                          {item.checked && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void onToggleItem(activeList.id, item.id)}
                        className="flex-1 min-w-0 text-left"
                      >
                        <span
                          className={`text-[15px] ${
                            item.checked
                              ? 'line-through text-[#787872] dark:text-[#71717A]'
                              : 'text-[#141413] dark:text-[#F4F4F1]'
                          }`}
                        >
                          {item.name}
                        </span>
                        {item.quantity && (
                          <span className="ml-2 text-xs text-[#5A5A55] dark:text-[#A1A1AA] tabular-nums">
                            · {item.quantity}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => void onDeleteItem(activeList.id, item.id)}
                        aria-label={`Rimuovi ${item.name}`}
                        className="min-h-[44px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-stone-400 hover:text-red-600 dark:hover:text-red-400 transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}

          {checkedCount > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void onClearChecked(activeList.id)}
                className="min-h-[40px] px-4 rounded-xl border border-[#E4E4DF] dark:border-[#2A2D33] bg-white dark:bg-[#191B1F] text-xs font-medium text-[#5A5A55] dark:text-[#D4D4D8] hover:text-red-600 dark:hover:text-red-400 transition-colors"
              >
                Rimuovi articoli presi ({checkedCount})
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
