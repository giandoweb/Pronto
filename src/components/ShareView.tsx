import React, {useState} from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Link2,
  Loader2,
  Share2,
  Smartphone,
  Unlink,
} from 'lucide-react';
import {
  formatCodeDisplay,
  normalizeCodeInput,
  type CustomList,
} from '../types';

interface ShareViewProps {
  lists: CustomList[];
  onJoinByCode: (code: string) => Promise<void>;
  onShareLocalList: (list: CustomList) => Promise<void>;
  onUnlinkSharedList: (listId: string) => void;
  onOpenList: (listId: string) => void;
}

export const ShareView: React.FC<ShareViewProps> = ({
  lists,
  onJoinByCode,
  onShareLocalList,
  onUnlinkSharedList,
  onOpenList,
}) => {
  const [joinCode, setJoinCode] = useState('');
  const [isJoining, setIsJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const sharedLists = lists.filter((l) => Boolean(l.shareCode));
  const localLists = lists.filter((l) => !l.shareCode);

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeCodeInput(joinCode);
    if (clean.length < 4) {
      setJoinError('Inserisci il codice completo ricevuto (es. K7M9-P2X4).');
      return;
    }
    setJoinError(null);
    setIsJoining(true);
    try {
      await onJoinByCode(clean);
      setJoinCode('');
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Codice non trovato.');
    } finally {
      setIsJoining(false);
    }
  };

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore
    }
  };

  const shareListLink = async (list: CustomList) => {
    if (!list.shareCode) return;
    const formatted = formatCodeDisplay(list.shareCode);
    const url = `${window.location.origin}/?codice=${encodeURIComponent(list.shareCode)}`;
    const shareText = `Unisciti alla lista "${list.name}" su Pronto. Codice: ${formatted}`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: list.name,
          text: shareText,
          url,
        });
        return;
      } catch {
        // User cancelled or share failed; fall back to copy
      }
    }
    await copyText(`${shareText}\n${url}`, `link-${list.id}`);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-white dark:bg-[#191B1F] border border-[#E4E4DF] dark:border-[#2A2D33] p-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-[#1D4ED8] dark:text-blue-400 flex items-center justify-center shrink-0">
            <Share2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-[#141413] dark:text-[#F4F4F1]">
              Condividi senza account
            </h2>
            <p className="mt-1 text-sm text-[#5A5A55] dark:text-[#A1A1AA] leading-relaxed">
              I tuoi dati restano salvati sul tuo dispositivo. Quando condividi una lista, l’app genera un codice alfanumerico: chiunque abbia quel codice può visualizzare, aggiungere o spuntare gli articoli in tempo reale da iPhone, Android o computer.
            </p>
          </div>
        </div>
      </div>

      {/* Join with code */}
      <section className="rounded-2xl bg-white dark:bg-[#191B1F] border border-[#E4E4DF] dark:border-[#2A2D33] p-5 space-y-3">
        <h3 className="text-[15px] font-semibold text-[#141413] dark:text-[#F4F4F1]">
          Hai già un codice? Unisciti alla lista
        </h3>
        <form onSubmit={(e) => void handleJoinSubmit(e)} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={joinCode}
            onChange={(e) => {
              setJoinCode(e.target.value.toUpperCase());
              setJoinError(null);
            }}
            placeholder="Es. K7M9-P2X4"
            maxLength={12}
            className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#F6F6F4] dark:bg-[#111214] border border-[#E4E4DF] dark:border-[#2A2D33] font-mono text-base tracking-wider uppercase text-[#141413] dark:text-[#F4F4F1] placeholder:text-[#787872] placeholder:font-sans placeholder:tracking-normal placeholder:normal-case focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
          />
          <button
            type="submit"
            disabled={isJoining || normalizeCodeInput(joinCode).length < 4}
            className="min-h-[48px] px-5 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-40 flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
          >
            {isJoining ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
            Apri lista
          </button>
        </form>
        {joinError && <p className="text-xs text-red-700 dark:text-red-400">{joinError}</p>}
      </section>

      {/* Active shared lists */}
      <section className="space-y-3">
        <h3 className="text-[15px] font-semibold text-[#141413] dark:text-[#F4F4F1] px-1">
          Liste condivise attive
          <span className="ml-2 text-xs font-normal text-[#5A5A55] dark:text-[#A1A1AA] tabular-nums">
            · {sharedLists.length}
          </span>
        </h3>

        {sharedLists.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#191B1F] border border-[#E4E4DF] dark:border-[#2A2D33] p-5 text-sm text-[#5A5A55] dark:text-[#A1A1AA]">
            Nessuna lista condivisa ancora. Scegli una lista qui sotto per generare il tuo primo codice.
          </div>
        ) : (
          <div className="space-y-3">
            {sharedLists.map((list) => {
              const formatted = formatCodeDisplay(list.shareCode || '');
              const codeCopied = copiedKey === `code-${list.id}`;
              const linkCopied = copiedKey === `link-${list.id}`;
              return (
                <div
                  key={list.id}
                  className="rounded-2xl bg-white dark:bg-[#191B1F] border border-[#E4E4DF] dark:border-[#2A2D33] p-4 space-y-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenList(list.id)}
                        className="text-base font-semibold text-[#141413] dark:text-[#F4F4F1] hover:text-[#1D4ED8] dark:hover:text-blue-400 truncate block text-left"
                      >
                        {list.name}
                      </button>
                      <p className="text-xs text-[#5A5A55] dark:text-[#A1A1AA] tabular-nums mt-0.5">
                        {list.items.length} articoli · sincronizzazione attiva
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenList(list.id)}
                      className="min-h-[38px] px-3 rounded-lg border border-[#E4E4DF] dark:border-[#2A2D33] text-xs font-medium text-[#141413] dark:text-[#F4F4F1] hover:bg-stone-50 dark:hover:bg-stone-800 whitespace-nowrap shrink-0"
                    >
                      Apri
                    </button>
                  </div>

                  {/* Alphanumeric code display */}
                  <div className="rounded-xl bg-[#F6F6F4] dark:bg-[#111214] border border-[#E4E4DF] dark:border-[#2A2D33] px-4 py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] text-[#5A5A55] dark:text-[#A1A1AA]">
                        Codice di accesso
                      </p>
                      <p className="font-mono text-xl font-semibold tracking-wider text-[#141413] dark:text-[#F4F4F1] tabular-nums">
                        {formatted}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyText(formatted, `code-${list.id}`)}
                      className="min-h-[40px] px-3.5 rounded-lg bg-white dark:bg-[#191B1F] border border-[#E4E4DF] dark:border-[#2A2D33] text-xs font-semibold text-[#141413] dark:text-[#F4F4F1] flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:bg-stone-50 dark:hover:bg-stone-800"
                    >
                      {codeCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      {codeCopied ? 'Copiato' : 'Copia'}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => void shareListLink(list)}
                      className="min-h-[40px] px-4 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-[#1E40AF] transition-colors"
                    >
                      {linkCopied ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                      {linkCopied ? 'Link copiato' : 'Invia link o codice'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onUnlinkSharedList(list.id)}
                      className="min-h-[40px] px-3 rounded-xl text-xs font-medium text-[#5A5A55] dark:text-[#A1A1AA] hover:text-red-600 dark:hover:text-red-400 flex items-center gap-1.5 transition-colors"
                    >
                      <Unlink className="w-3.5 h-3.5" />
                      Scollega dal dispositivo
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Local lists ready to share */}
      {localLists.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-[15px] font-semibold text-[#141413] dark:text-[#F4F4F1] px-1">
            Genera un codice per una lista locale
          </h3>
          <div className="rounded-2xl bg-white dark:bg-[#191B1F] border border-[#E4E4DF] dark:border-[#2A2D33] divide-y divide-[#E4E4DF] dark:divide-[#2A2D33]">
            {localLists.map((list) => (
              <div key={list.id} className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[15px] font-medium text-[#141413] dark:text-[#F4F4F1] truncate">
                    {list.name}
                  </p>
                  <p className="text-xs text-[#5A5A55] dark:text-[#A1A1AA] tabular-nums">
                    {list.items.length} articoli · privata su questo dispositivo
                  </p>
                </div>
                <button
                  type="button"
                  disabled={sharingId === list.id}
                  onClick={async () => {
                    setSharingId(list.id);
                    try {
                      await onShareLocalList(list);
                    } finally {
                      setSharingId(null);
                    }
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-[#141413] dark:bg-[#F4F4F1] text-white dark:text-[#141413] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:opacity-90 disabled:opacity-40"
                >
                  {sharingId === list.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Share2 className="w-3.5 h-3.5" />
                  )}
                  Genera codice
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Honest sync note */}
      <div className="flex items-start gap-3 px-1 text-xs text-[#5A5A55] dark:text-[#A1A1AA] leading-relaxed">
        <Smartphone className="w-4 h-4 shrink-0 mt-0.5" />
        <p>
          A differenza di iCloud (limitato ai dispositivi Apple), la condivisione tramite codice funziona allo stesso modo tra iPhone, iPad, Mac e smartphone Android. Attenzione: chiunque conosca il codice può aprire e modificare la lista condivisa.
        </p>
      </div>
    </div>
  );
};
