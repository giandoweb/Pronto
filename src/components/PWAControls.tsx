import React, {useState} from 'react';
import {Download, Share, WifiOff, X} from 'lucide-react';
import {useOnlineStatus, usePWAInstall} from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{fullWidth?: boolean}> = ({fullWidth = false}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return (
      <p className="text-xs text-[#5A5A55] dark:text-[#A1A1AA]">
        App già installata sulla schermata Home.
      </p>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`min-h-[44px] px-4 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] transition-colors flex items-center justify-center gap-2 whitespace-nowrap ${
          fullWidth ? 'w-full' : ''
        }`}
      >
        <Download className="w-4 h-4" />
        Installa su Home
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowIOSGuide(true)}
        className={`min-h-[44px] px-4 rounded-xl border border-[#E4E4DF] dark:border-[#2A2D33] bg-white dark:bg-[#191B1F] text-[#141413] dark:text-[#F4F4F1] text-sm font-medium hover:bg-stone-50 dark:hover:bg-stone-800 transition-colors flex items-center justify-center gap-2 whitespace-nowrap ${
          fullWidth ? 'w-full' : ''
        }`}
      >
        <Share className="w-4 h-4" />
        {isIOS ? 'Aggiungi a iPhone / iPad' : 'Come installare su Home'}
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4 animate-fade-in"
          onClick={() => setShowIOSGuide(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Guida installazione su schermata Home"
        >
          <div
            className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#191B1F] border border-[#E4E4DF] dark:border-[#2A2D33] p-5 shadow-2xl animate-sheet-up pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-semibold text-[#141413] dark:text-[#F4F4F1]">
                Aggiungi Pronto alla Home
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Chiudi guida"
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#5A5A55] dark:text-[#A1A1AA]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-sm text-[#3F3F3B] dark:text-[#D4D4D8] leading-relaxed">
              <div>
                <p className="font-semibold text-[#141413] dark:text-[#F4F4F1]">Su iPhone e iPad (Safari)</p>
                <p className="mt-1">
                  1. Tocca l’icona <strong>Condividi</strong> nella barra in basso.
                  <br />
                  2. Scorri e scegli <strong>Aggiungi alla schermata Home</strong>.
                  <br />
                  3. Conferma con <strong>Aggiungi</strong>.
                </p>
              </div>
              <div className="pt-2 border-t border-[#E4E4DF] dark:border-[#2A2D33]">
                <p className="font-semibold text-[#141413] dark:text-[#F4F4F1]">Su Android (Chrome)</p>
                <p className="mt-1">
                  Tocca il menu con i tre puntini in alto a destra e seleziona{' '}
                  <strong>Installa app</strong> oppure <strong>Aggiungi a schermata Home</strong>.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] transition-colors"
            >
              Ho capito
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-5 left-4 z-40 flex items-center gap-2 rounded-xl bg-amber-900 text-amber-50 border border-amber-700 px-3.5 py-2 text-xs font-medium shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline · i dati restano salvati sul dispositivo</span>
    </div>
  );
};
